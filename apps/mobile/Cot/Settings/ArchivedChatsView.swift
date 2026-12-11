import SwiftUI

/// Chats archived from the history drawer, as in ChatGPT's Archived chats:
/// tap one to read it, swipe to unarchive it back into the history or to
/// delete it. Pushed from Settings. Mirrors `archived-settings.tsx`.
struct ArchivedChatsView: View {
    let store: ChatStore
    /// Closes Settings once the tapped chat is showing.
    let onOpen: () -> Void

    @State private var chats: [ChatSummary]?
    @State private var next: String?
    @State private var loadingMore = false
    @State private var error: String?

    var body: some View {
        List {
            if let error {
                Text(error).font(.footnote).foregroundStyle(.red)
            }
            if chats?.isEmpty == true {
                Text("Nothing archived.").foregroundStyle(.secondary)
            }
            ForEach(chats ?? []) { chat in
                Button {
                    store.openChat(chat.id)
                    onOpen()
                } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(chat.title).lineLimit(1)
                        Text(chat.updatedAt.formatted(date: .abbreviated, time: .omitted))
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
                .foregroundStyle(.primary)
                .swipeActions {
                    Button("Delete", role: .destructive) {
                        Task { await run(chat) { try await store.deleteChat(chat.id) } }
                    }
                    Button("Unarchive", systemImage: "tray.and.arrow.up") {
                        Task {
                            await run(chat) { try await store.archiveChat(chat.id, archived: false) }
                        }
                    }
                    .tint(.blue)
                }
            }
            if next != nil {
                ProgressView()
                    .frame(maxWidth: .infinity)
                    .onAppear { Task { await more() } }
            }
        }
        .overlay {
            if chats == nil, error == nil {
                ProgressView()
            }
        }
        .navigationTitle("Archived chats")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func load() async {
        do {
            let page = try await store.chats(archived: true)
            chats = page.chats
            next = page.next
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    /// The page after the ones shown, added below them, once at a time.
    private func more() async {
        guard let cursor = next, !loadingMore else { return }
        loadingMore = true
        defer { loadingMore = false }
        do {
            let page = try await store.chats(after: cursor, archived: true)
            chats = (chats ?? []).appending(page.chats)
            next = page.next
        } catch {
            self.error = error.localizedDescription
        }
    }

    /// Unarchives or deletes a chat, which then leaves this list.
    private func run(_ chat: ChatSummary, _ action: () async throws -> Void) async {
        do {
            try await action()
            chats = chats?.filter { $0.id != chat.id }
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}
