import Foundation
import Observation

/// The history drawer's list and what it does to chats: pin, archive,
/// rename, export and delete, one or several at a time. A delete leaves the
/// list at once and can be undone for a few seconds; it reaches the server
/// after that, or when the drawer closes. Mirrors `use-chat-search.ts` and
/// `use-history-actions.ts`.
@MainActor
@Observable
final class HistoryModel {
    var chats: [ChatSummary]?
    var pinned: [ChatSummary] = []
    var error: String?
    /// The cursor of the page after the ones shown; nil when all are.
    var next: String?
    /// Showing the archive instead of the list.
    var showingArchive = false
    /// The chats picked while selecting; nil when not selecting.
    var picked: Set<String>?
    /// "Chat deleted", with Undo, while a delete waits.
    private(set) var undoText: String?
    /// A Markdown file to hand to the share sheet (Export).
    var exported: URL?

    private let store: ChatStore
    private var loadingMore = false
    private var pending: (ids: [String], chats: [ChatSummary]?, pinned: [ChatSummary], task: Task<Void, Never>)?

    init(store: ChatStore) {
        self.store = store
    }

    /// Every chat shown that can be selected, pinned ones first: not the
    /// main chat, which always stays.
    var all: [ChatSummary] {
        (pinned + (chats ?? [])).filter { !$0.main }
    }

    // MARK: Loading

    /// The newest chats (or the archive), or the matches once typing pauses.
    func load(query: String) async {
        next = nil
        if query.isEmpty {
            do {
                if showingArchive {
                    let list = try await store.archivedChats()
                    guard !Task.isCancelled else { return }
                    chats = list
                    pinned = []
                } else {
                    let page = try await store.chats()
                    guard !Task.isCancelled else { return }
                    chats = page.chats
                    pinned = page.pinned ?? []
                    next = page.next
                }
                error = nil
            } catch {
                self.error = error.localizedDescription
            }
            return
        }
        try? await Task.sleep(for: .milliseconds(250))
        guard !Task.isCancelled else { return }
        do {
            chats = try await store.searchChats(query)
            pinned = []
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    /// The page after the ones shown, added below them, once at a time.
    func more(query: String) async {
        guard let cursor = next, !loadingMore else { return }
        loadingMore = true
        defer { loadingMore = false }
        do {
            let page = try await store.chats(after: cursor)
            // The query changed meanwhile and the list was reloaded.
            guard next == cursor, query.isEmpty else { return }
            chats = (chats ?? []).appending(page.chats)
            next = page.next
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    // MARK: Actions

    private func drop(_ ids: Set<String>) {
        chats = chats?.filter { !ids.contains($0.id) }
        pinned = pinned.filter { !ids.contains($0.id) }
    }

    func pin(_ chat: ChatSummary) async {
        let pinning = !chat.pinned
        guard await attempt({ try await store.updateChat(chat.id, pinned: pinning) }) else { return }
        drop([chat.id])
        var moved = chat
        moved.pinned = pinning
        if pinning {
            pinned = (pinned + [moved]).sorted { $0.updatedAt > $1.updatedAt }
        } else {
            chats = ((chats ?? []) + [moved]).sorted { $0.updatedAt > $1.updatedAt }
        }
    }

    /// Archived chats leave the list; restored ones leave the archive.
    func archive(_ chats: [ChatSummary]) async {
        let archiving = !showingArchive
        for chat in chats {
            guard await attempt({ try await store.updateChat(chat.id, archived: archiving) }) else {
                return
            }
            drop([chat.id])
        }
    }

    func rename(_ chat: ChatSummary, to title: String) async {
        let clean = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty, clean != chat.title else { return }
        guard await attempt({ try await store.renameChat(chat.id, title: clean) }) else { return }
        let renamed = { (item: ChatSummary) -> ChatSummary in
            var copy = item
            if copy.id == chat.id {
                copy.title = clean
            }
            return copy
        }
        chats = chats?.map(renamed)
        pinned = pinned.map(renamed)
    }

    func export(_ chat: ChatSummary, token: String?) async {
        do {
            exported = try await ChatExport.file(chatID: chat.id, title: chat.title, token: token)
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    /// Takes the chats off the list now and deletes them in a few seconds.
    func remove(_ removed: [ChatSummary]) {
        flush()
        let ids = removed.map(\.id)
        let task = Task { [weak self] in
            try? await Task.sleep(for: .seconds(5))
            guard !Task.isCancelled else { return }
            self?.flush()
        }
        pending = (ids, chats, pinned, task)
        drop(Set(ids))
        undoText = ids.count == 1 ? "Chat deleted" : "\(ids.count) chats deleted"
    }

    func undo() {
        guard let waiting = pending else { return }
        waiting.task.cancel()
        pending = nil
        chats = waiting.chats
        pinned = waiting.pinned
        undoText = nil
    }

    /// Sends the waiting delete, if any (also when the drawer closes).
    func flush() {
        guard let waiting = pending else { return }
        waiting.task.cancel()
        pending = nil
        undoText = nil
        Task {
            for id in waiting.ids {
                _ = await attempt({ try await store.deleteChat(id) })
            }
        }
    }

    /// Runs a call; false (with the error shown) on failure.
    private func attempt(_ action: () async throws -> Void) async -> Bool {
        do {
            try await action()
            error = nil
            return true
        } catch {
            self.error = error.localizedDescription
            return false
        }
    }
}
