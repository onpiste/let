import Foundation

/// Holds back a streaming reply's chunks so the chat redraws at most once per
/// `interval`, like the web chat's `experimental_throttle` (chat-pane.tsx).
/// Redrawing the list on every token made the rows flicker and the scroll
/// position jump up and down while a reply streamed in. Only the reply's own
/// growth waits: a new message, the end of a turn or an error shows at once.
struct ReplyBuffer {
    var interval: TimeInterval = 0.05

    /// The newest version of the reply, not yet shown.
    private(set) var pending: ChatMessage?
    private var nextShow = Date.distantPast

    /// Whether `reply` can wait; if so it is kept until `take`.
    mutating func hold(_ reply: ChatMessage, now: Date = Date()) -> Bool {
        guard now < nextShow else {
            pending = nil
            nextShow = now.addingTimeInterval(interval)
            return false
        }
        pending = reply
        return true
    }

    /// The reply held back, if any; showing it starts a new interval.
    mutating func take(now: Date = Date()) -> ChatMessage? {
        defer { pending = nil }
        if pending != nil {
            nextShow = now.addingTimeInterval(interval)
        }
        return pending
    }

    /// `messages` with the held-back reply in place of its shown version.
    func applied(to messages: [ChatMessage]) -> [ChatMessage] {
        guard let pending, let index = messages.firstIndex(where: { $0.id == pending.id })
        else { return messages }
        var updated = messages
        updated[index] = pending
        return updated
    }
}
