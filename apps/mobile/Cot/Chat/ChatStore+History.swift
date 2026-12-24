import Foundation

/// The conversations (AssistantRpc listChatPage / currentChat / newChat /
/// openChat / deleteChat / renameChat / updateChat / searchChats). Each chat is its own agent on the
/// server, so opening another one never stops a reply that is still running.
extension ChatStore {
    /// The newest chats (or the archived ones), a page at a time: nil for
    /// the first page, then the `next` of the page before.
    func chats(after cursor: String? = nil, archived: Bool = false) async throws -> ChatPage {
        // listChatPage; listChats (one array) stays for older builds.
        try await socket.call(
            "listChatPage", [cursor.map { .string($0) } ?? .null, .bool(archived)]
        )
        .decoded(as: ChatPage.self)
    }

    /// The chat the empty state offers to continue (use-recent-chat.ts);
    /// nil when there is none or the list can't be read. Learns which chat
    /// is the main one from the same list.
    func loadRecentChat() async -> ChatSummary? {
        let open = chatID
        do {
            let page = try await chats()
            mainChatID = page.mainChatID
            return page.chatToContinue(openID: open)
        } catch {
            DevLog.warn("chat", "Loading the recent chat failed: \(error.localizedDescription)")
            return nil
        }
    }

    /// The whole archive, newest first: every page of it, as it is short.
    func archivedChats() async throws -> [ChatSummary] {
        var all: [ChatSummary] = []
        var cursor: String?
        repeat {
            let page = try await chats(after: cursor, archived: true)
            all = all.appending(page.chats)
            cursor = page.next
        } while cursor != nil
        return all
    }

    /// Pins or unpins a chat, or moves it into the archive or back.
    func updateChat(_ id: String, pinned: Bool? = nil, archived: Bool? = nil) async throws {
        var changes: [String: JSONValue] = [:]
        if let pinned {
            changes["pinned"] = .bool(pinned)
        }
        if let archived {
            changes["archived"] = .bool(archived)
        }
        _ = try await socket.call("updateChat", [.string(id), .object(changes)])
        // The server moved on from the open chat: show the one it picks next.
        if archived == true, id == chatID {
            try await show(chat: currentChat())
        }
    }

    /// The chat to open on start: the main one, or one used within the hour.
    func currentChat() async throws -> String {
        try await socket.call("currentChat").decoded(as: String.self)
    }

    func newChat() async throws {
        let id = try await socket.call("newChat").decoded(as: String.self)
        show(chat: id)
        markNewChatLoaded()
    }

    /// Shows the chat at once; marking it as the one in use (which Telegram
    /// follows) happens in the background, so the switch never waits on it.
    func openChat(_ id: String) {
        askedCurrent = true
        show(chat: id)
        Task {
            do { _ = try await socket.call("openChat", [.string(id)]) } catch {
                report(error.localizedDescription)
            }
        }
    }

    func deleteChat(_ id: String) async throws {
        _ = try await socket.call("deleteChat", [.string(id)])
        // The open chat is gone: show the one the server picks next.
        if id == chatID {
            try await show(chat: currentChat())
        }
    }

    /// Gives a chat the user's own title, which the model then leaves alone.
    func renameChat(_ id: String, title: String) async throws {
        _ = try await socket.call("renameChat", [.string(id), .string(title)])
    }

    /// Chats whose title or text contains `query`, each with a snippet.
    func searchChats(_ query: String) async throws -> [ChatSummary] {
        try await socket.call("searchChats", [.string(query)])
            .decoded(as: [ChatSummary].self)
    }

    func startNewChat() {
        Task {
            do { try await newChat() } catch { report(error.localizedDescription) }
        }
    }
}
