import Foundation

/// An AI SDK `UIMessage`. The parts stay as raw JSON (see `JSONValue`) so the
/// whole conversation can be sent back to the server unchanged; the accessors
/// below read what the UI needs.
struct ChatMessage: Identifiable, Equatable {
    var id: String
    var role: String
    var parts: [JSONValue]
    /// Fields besides id/role/parts (e.g. metadata), kept for the round trip.
    var extra: [String: JSONValue] = [:]

    init(id: String, role: String, parts: [JSONValue], extra: [String: JSONValue] = [:]) {
        self.id = id
        self.role = role
        self.parts = parts
        self.extra = extra
    }

    init?(json: JSONValue) {
        guard let object = json.object, let id = object["id"]?.string,
              let role = object["role"]?.string
        else { return nil }
        self.id = id
        self.role = role
        parts = object["parts"]?.array ?? []
        var extra = object
        for key in ["id", "role", "parts"] {
            extra[key] = nil
        }
        self.extra = extra
    }

    var json: JSONValue {
        var object = extra
        object["id"] = .string(id)
        object["role"] = .string(role)
        object["parts"] = .array(parts)
        return .object(object)
    }

    static func user(
        text: String, attachments: [Attachment], replyTo: ReplyQuote? = nil
    ) -> ChatMessage {
        var parts = attachments.map(\.part)
        if !text.isEmpty {
            parts.append(.object(["type": .string("text"), "text": .string(text)]))
        }
        var metadata: [String: JSONValue] = ["createdAt": .number(Date().timeIntervalSince1970 * 1000)]
        if let replyTo {
            metadata["replyTo"] = replyTo.json
        }
        return ChatMessage(
            id: randomID(), role: "user", parts: parts, extra: ["metadata": .object(metadata)]
        )
    }

    /// When the message was sent, if it was stamped (older ones are not).
    var createdAt: Date? {
        extra["metadata"]?["createdAt"]?.number.map { Date(timeIntervalSince1970: $0 / 1000) }
    }

    /// Adds the metadata a stream's `start` chunk carries, and a local
    /// timestamp if the server sent none. Existing keys win, so a resumed
    /// reply keeps the time it was first started.
    mutating func stamp(with metadata: JSONValue?) {
        var merged = extra["metadata"]?.object ?? [:]
        for (key, value) in metadata?.object ?? [:] where merged[key] == nil {
            merged[key] = value
        }
        if merged["createdAt"] == nil {
            merged["createdAt"] = .number(Date().timeIntervalSince1970 * 1000)
        }
        extra["metadata"] = .object(merged)
    }

    var isUser: Bool {
        role == "user"
    }

    // The pattern is a constant, so compiling it cannot fail.
    // swiftlint:disable:next force_try
    private static let inlineFile = try! NSRegularExpression(
        pattern: "<file name=\"([^\"]*)\">\\n([\\s\\S]*?)\\n</file>\\n?"
    )

    private var rawText: String {
        parts.compactMap { $0["type"]?.string == "text" ? $0["text"]?.string : nil }.joined()
    }

    /// The text a user typed, without the files inlined into it.
    var plainText: String {
        let text = rawText
        let range = NSRange(text.startIndex..., in: text)
        return Self.inlineFile.stringByReplacingMatches(in: text, range: range, withTemplate: "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// What Copy and Share hand out: the typed text, or the assistant's answer
    /// without its reasoning and tool calls.
    var shareText: String {
        if isUser {
            return plainText
        }
        return parts
            .compactMap { $0["type"]?.string == "text" ? $0["text"]?.string : nil }
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
            .joined(separator: "\n\n")
    }

    /// A file attached to a user message, as its tile shows it.
    struct FilePreview {
        let name: String
        /// The file's bytes: decoded from its data URL, or an inline text
        /// file's body. Opened in Quick Look; drawn as a thumbnail for images.
        let data: Data?
        let isImage: Bool
    }

    /// The files attached to a user message, with their bytes (thumbnails,
    /// Quick Look), in the order of its parts (`userContent` in
    /// message-text.ts): the order an edit's kept-file indices count in
    /// (`editedParts`).
    var attachmentPreviews: [FilePreview] {
        parts.flatMap { part -> [FilePreview] in
            switch part["type"]?.string {
            case "file":
                return [FilePreview(
                    name: part["filename"]?.string ?? "file",
                    data: Self.dataURLBytes(part["url"]?.string),
                    isImage: part["mediaType"]?.string?.hasPrefix("image/") == true
                )]
            case "text":
                let text = part["text"]?.string ?? ""
                return Self.inlineFile.matches(in: text, range: NSRange(text.startIndex..., in: text))
                    .compactMap { match -> FilePreview? in
                        guard let name = Range(match.range(at: 1), in: text) else { return nil }
                        let body = Range(match.range(at: 2), in: text).map { Data(text[$0].utf8) }
                        return FilePreview(name: String(text[name]), data: body, isImage: false)
                    }
            default:
                return []
            }
        }
    }

    /// The reply stopped at the model's length limit (`replyTruncated` in
    /// turns.ts): Continue carries it on.
    var truncated: Bool {
        extra["metadata"]?["truncated"]?.bool == true
    }

    /// Names of the files attached to a user message.
    var attachmentNames: [String] {
        attachmentPreviews.map(\.name)
    }

    private static func dataURLBytes(_ url: String?) -> Data? {
        guard let url, url.hasPrefix("data:"), let comma = url.firstIndex(of: ",") else { return nil }
        return Data(base64Encoded: String(url[url.index(after: comma)...]))
    }

    var items: [MessageItem] {
        parts.enumerated().compactMap { index, part -> MessageItem? in
            guard let type = part["type"]?.string else { return nil }
            let id = "\(id)#\(index)"
            switch type {
            case "text":
                return .text(id: id, part["text"]?.string ?? "")
            case "reasoning":
                return .reasoning(
                    id: id, text: part["text"]?.string ?? "",
                    streaming: part["state"]?.string == "streaming"
                )
            case "dynamic-tool":
                return ToolCall(part: part, name: part["toolName"]?.string ?? "tool").map {
                    .tool(id: id, $0)
                }
            case _ where type.hasPrefix("tool-"):
                return ToolCall(part: part, name: String(type.dropFirst(5)))
                    .map { .tool(id: id, $0) }
            default:
                return nil
            }
        }
    }

    /// Whether an assistant message shows anything yet: text, reasoning or a
    /// tool call (message-text.ts `hasVisibleContent`).
    var hasVisibleContent: Bool {
        items.contains { item in
            switch item {
            case let .text(_, text), let .reasoning(_, text, _):
                !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            case .tool:
                true
            }
        }
    }

    /// Whether a reply has said something or used a tool, so it can't be
    /// withdrawn any more (`hasAnswered` in send-queue.ts).
    var hasAnswered: Bool {
        items.contains { item in
            switch item {
            case let .text(_, text):
                !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            case .reasoning:
                false
            case .tool:
                true
            }
        }
    }

        func partIndex(toolCallID: String) -> Int? {
        parts.firstIndex { $0["toolCallId"]?.string == toolCallID }
    }
}

enum MessageItem: Identifiable {
    case text(id: String, String)
    case reasoning(id: String, text: String, streaming: Bool)
    case tool(id: String, ToolCall)

    var id: String {
        switch self {
        case let .text(id, _), let .reasoning(id, _, _), let .tool(id, _): id
        }
    }
}

struct ToolCall: Equatable {
    enum State: String {
        case inputStreaming = "input-streaming"
        case inputAvailable = "input-available"
        case approvalRequested = "approval-requested"
        case approvalResponded = "approval-responded"
        case outputAvailable = "output-available"
        case outputError = "output-error"
        case outputDenied = "output-denied"
    }

    let callID: String
    let name: String
    let state: State
    let input: JSONValue?
    let output: JSONValue?
    let errorText: String?
    let approvalID: String?

    init?(part: JSONValue, name: String) {
        guard let callID = part["toolCallId"]?.string else { return nil }
        self.callID = callID
        self.name = name
        state = part["state"]?.string.flatMap(State.init(rawValue:)) ?? .inputAvailable
        input = part["input"]
        output = part["output"]
        errorText = part["errorText"]?.string
        approvalID = part["approval"]?["id"]?.string
    }

    var isDone: Bool {
        state == .outputAvailable
    }

    /// Errored, denied, or a command that exited non-zero (tool-chip.tsx).
    var isFailed: Bool {
        if state == .outputError || state == .outputDenied { return true }
        if let code = exitCode { return code != 0 }
        return false
    }

    var isRunning: Bool {
        state == .inputAvailable || state == .approvalResponded
    }

    /// The sandbox's exit code, when this is a finished `runCommand`.
    var exitCode: Int? {
        guard isDone, let code = output?["exitCode"]?.number else { return nil }
        return Int(code)
    }

    var awaitsApproval: Bool {
        state == .approvalRequested && approvalID != nil
    }

    /// The JPEG a finished `browserScreenshot` returned (BrowserScreenshot
    /// in @runlet/shared); `screenshotOf` on the web.
    var screenshot: Data? {
        guard name == "browserScreenshot", isDone,
              output?["mediaType"]?.string == "image/jpeg",
              let base64 = output?["data"]?.string
        else { return nil }
        return Data(base64Encoded: base64)
    }

    /// The first argument worth showing next to the tool's name.
    var detail: String {
        if name == Artifact.tool {
            return input?["title"]?.string ?? ""
        }
        for key in ["command", "path", "content", "description", "topic", "query", "url"] {
            if let text = input?[key]?.string, !text.isEmpty {
                return text
            }
        }
        return ""
    }
}

func randomID(length: Int = 16) -> String {
    let alphabet = Array("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")
    return String((0 ..< length).compactMap { _ in alphabet.randomElement() })
}
