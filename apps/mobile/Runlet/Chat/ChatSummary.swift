import Foundation

/// One conversation in the history list (ChatSummary in @runlet/shared chats.ts).
struct ChatSummary: Decodable, Identifiable, Equatable {
    let id: String
    /// Changed in place after `renameChat`.
    var title: String
    let updatedAt: Date
    /// The chat last written in from any client.
    let active: Bool
    /// The one conversation for everything, which every account always has.
    let main: Bool
    /// The chat scheduled tasks run in, apart from the user's own chats.
    let tasks: Bool
    /// Moved out of the history list (`updateChat`); changed in place.
    var archived: Bool
    /// The assistant is still answering in this chat.
    let running: Bool
    /// Kept at the top of the list (`updateChat`).
    var pinned: Bool
    /// A reply came while no client had the chat open; cleared by `openChat`.
    var unread: Bool
    /// From `searchChats`: the text around the first match.
    let snippet: String?

    private enum Keys: String, CodingKey {
        case id, title, updatedAt, active, main, tasks, running, pinned, unread, archived, snippet
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        active = try c.decode(Bool.self, forKey: .active)
        // Missing from servers before the main chat, and sent only when set.
        main = try c.decodeIfPresent(Bool.self, forKey: .main) ?? false
        // Missing from servers before the Tasks chat.
        tasks = try c.decodeIfPresent(Bool.self, forKey: .tasks) ?? false
        running = try c.decodeIfPresent(Bool.self, forKey: .running) ?? false
        // Missing from servers before pinning and archiving.
        pinned = try c.decodeIfPresent(Bool.self, forKey: .pinned) ?? false
        archived = try c.decodeIfPresent(Bool.self, forKey: .archived) ?? false
        // Missing from servers before unread chats, and sent only when set.
        unread = try c.decodeIfPresent(Bool.self, forKey: .unread) ?? false
        snippet = try c.decodeIfPresent(String.self, forKey: .snippet)
        let iso = try c.decode(String.self, forKey: .updatedAt)
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        updatedAt = formatter.date(from: iso) ?? Date()
    }
}

/// One page of the history list (ChatPage in @runlet/shared chats.ts): pass
/// `next` back to `listChatPage` for the page after it; nil on the last one.
/// The first page also carries every pinned chat, which `chats` leaves out,
/// led by the main chat.
struct ChatPage: Decodable {
    let chats: [ChatSummary]
    let next: String?
    let pinned: [ChatSummary]?
}

extension ChatPage {
    /// The conversation a new chat offers to pick up again: the newest one
    /// with a title, other than the open chat, the Tasks chat and the main
    /// chat (`chatToContinue` in chats.ts).
    func chatToContinue(openID: String?) -> ChatSummary? {
        ((pinned ?? []) + chats)
            .filter { $0.id != openID && !$0.tasks && !$0.main }
            .filter { !$0.title.trimmingCharacters(in: .whitespaces).isEmpty }
            .max { $0.updatedAt < $1.updatedAt }
    }

    /// The main chat's id (`mainChatId` in chats.ts).
    var mainChatID: String? {
        pinned?.first(where: \.main)?.id
    }
}

extension [ChatSummary] {
    /// Adds a page, keeping the copy of a chat already shown (it moves to
    /// the top when written in while the user scrolls). `appendChats` in TS.
    func appending(_ page: [ChatSummary]) -> [ChatSummary] {
        let seen = Set(map(\.id))
        return self + page.filter { !seen.contains($0.id) }
    }
}
