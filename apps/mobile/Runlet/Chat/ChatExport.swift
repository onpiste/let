import Foundation

/// A conversation as a Markdown file, for Export in the history list. Its
/// messages come from the chat's own `get-messages` route, so any chat can
/// be exported, not only the open one. Mirrors `lib/export-chat.ts` and
/// `chatMarkdown` in messages.ts.
enum ChatExport {
    static func file(chatID: String, title: String, token: String?) async throws -> URL {
        var request = URLRequest(url: Config.url("chat/sub/chat/\(chatID)/get-messages"))
        if let token {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200 else {
            throw AgentSocket.RPCError(message: "Couldn't load the chat (\(status)).")
        }
        let json = try JSONDecoder().decode(JSONValue.self, from: data)
        let messages = (json.array ?? []).compactMap(ChatMessage.init(json:))
        let url = FileManager.default.temporaryDirectory
            .appendingPathComponent(fileName(title))
        try markdown(title: title, messages: messages)
            .write(to: url, atomically: true, encoding: .utf8)
        return url
    }

    static func markdown(title: String, messages: [ChatMessage]) -> String {
        let turns = messages.compactMap { message -> String? in
            var lines = message.attachmentPreviews.map { "📎 \($0.name)" }
            let text = message.isUser ? message.plainText : message.shareText
            if !text.isEmpty {
                lines.append(text)
            }
            guard !lines.isEmpty else { return nil }
            let who = message.isUser ? "You" : "Assistant"
            return "### \(who)\n\n\(lines.joined(separator: "\n\n"))"
        }
        return "# \(title)\n\n\(turns.joined(separator: "\n\n"))\n"
    }

    private static func fileName(_ title: String) -> String {
        let bad = CharacterSet(charactersIn: "\\/:*?\"<>|\n\r")
        let base = title.components(separatedBy: bad).joined(separator: " ")
            .trimmingCharacters(in: .whitespaces)
        return "\((base.isEmpty ? "Chat" : String(base.prefix(60)))).md"
    }
}
