import Foundation

// What the assistant did behind its replies: its thinking and routine tool
// calls. The chat leaves them out and the sheet behind the assistant's avatar
// lists them. The same rules as `activity.ts` in @cot/shared.

extension MessageItem {
    enum Place {
        case chat, activity
    }

    /// Where it shows: in the chat (the answer, and whatever the user has to
    /// see or act on), in the activity sheet, or nowhere (`partPlace`).
    var place: Place? {
        switch self {
        case let .text(_, text):
            text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : .chat
        case let .reasoning(_, text, _):
            text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : .activity
        case let .tool(_, call):
            call.showsInChat ? .chat : .activity
        }
    }
}

extension ToolCall {
    fileprivate var showsInChat: Bool {
        // Waiting for a yes or no.
        if state == .approvalRequested { return true }
        switch name {
        case AskUserQuestion.toolName, "sendEmail": return true
        case Artifact.tool: return state != .outputError
        case "browserScreenshot": return isDone
        default: return false
        }
    }

    fileprivate var isOver: Bool {
        state == .outputAvailable || state == .outputError || state == .outputDenied
    }
}

extension ChatMessage {
    /// The parts of a reply the chat shows. A finished reply that would show
    /// nothing at all (stopped before its answer) shows its activity after
    /// all, rather than leave a blank turn (`shownInChat`).
    func chatItems(settled: Bool) -> [MessageItem] {
        let items = items.filter { $0.place != nil }
        let chat = items.filter { $0.place == .chat }
        return chat.isEmpty && settled ? items : chat
    }

    /// Whether a running reply is busy out of sight, so the chat shows the
    /// typing dots (`workingUnseen`).
    var isWorkingUnseen: Bool {
        guard let last = items.last(where: { $0.place != nil }), last.place == .chat else { return true }
        if case let .tool(_, call) = last { return call.isOver }
        return false
    }
}

extension [ChatMessage] {
    /// The calls of the latest reply that wait for a yes or no
    /// (`pendingApprovals`).
    var pendingApprovals: [ToolCall] {
        guard let last, !last.isUser else { return [] }
        return last.items.compactMap { item in
            guard case let .tool(_, call) = item, call.awaitsApproval else { return nil }
            return call
        }
    }
}

/// One reply's activity (`ActivityEntry`).
struct ActivityEntry: Identifiable {
    /// The reply's message id.
    let id: String
    /// What it was working on: the message it answers.
    let title: String
    let date: Date?
    let steps: [MessageItem]

    /// The replies that did something behind the scenes, newest first.
    static func entries(_ messages: [ChatMessage]) -> [ActivityEntry] {
        var entries: [ActivityEntry] = []
        var title = ""
        for message in messages {
            if message.isUser {
                let line = message.plainText.split(separator: "\n").first.map(String.init)
                title = line ?? message.attachmentNames.joined(separator: ", ")
                continue
            }
            let steps = message.items.filter { $0.place == .activity }
            guard !steps.isEmpty else { continue }
            entries.append(ActivityEntry(
                id: message.id, title: title.isEmpty ? "Background work" : title,
                date: message.createdAt, steps: steps
            ))
        }
        return entries.reversed()
    }
}

/// Entries under the day they ran, in the history list's groups. One without
/// a date joins the group before it (`groupChats`).
struct ActivityDay: Identifiable {
    let group: ChatGroup
    var entries: [ActivityEntry]
    var id: ChatGroup {
        group
    }

    static func days(_ entries: [ActivityEntry], now: Date = .now) -> [ActivityDay] {
        var days: [ActivityDay] = []
        for entry in entries {
            let group = entry.date.map { ChatGroup($0, now: now) } ?? days.last?.group ?? .older
            if let index = days.firstIndex(where: { $0.group == group }) {
                days[index].entries.append(entry)
            } else {
                days.append(ActivityDay(group: group, entries: [entry]))
            }
        }
        return days
    }
}
