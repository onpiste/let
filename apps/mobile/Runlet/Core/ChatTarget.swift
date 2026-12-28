import Foundation

/// Which chat, and optionally which message in it, a tapped alert opens.
/// Mirrors `chatPath` / `chatTargetFromPath` in @runlet/shared (chat-path.ts).
struct ChatTarget: Equatable {
    let chatID: String
    let messageID: String?

    /// `/chats/<id>` or `/chats/<id>/<message>`; nil for any other path.
    init?(path: String) {
        let prefix = "/chats/"
        guard path.hasPrefix(prefix) else { return nil }
        let parts = path.dropFirst(prefix.count)
            .split(separator: "/", omittingEmptySubsequences: false)
        // A trailing slash leaves one empty part, as the web's regex allows.
        let trimmed = parts.last == "" && parts.count > 1 ? Array(parts.dropLast()) : parts
        guard (1 ... 2).contains(trimmed.count),
              let chat = String(trimmed[0]).removingPercentEncoding, !chat.isEmpty
        else { return nil }
        var message: String?
        if trimmed.count == 2 {
            guard let id = String(trimmed[1]).removingPercentEncoding, !id.isEmpty else { return nil }
            message = id
        }
        chatID = chat
        messageID = message
    }
}
