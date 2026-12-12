import Foundation

/// Find in the open chat: which messages contain the words, and which of
/// them is current, counted from the newest. Mirrors `use-find.ts`.
struct ChatFind: Equatable {
    var query = ""
    /// How many matches back from the newest the current one is.
    var fromEnd = 0

    private var needle: String {
        query.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// The ids of the messages that contain the words, oldest first.
    func matches(in messages: [ChatMessage]) -> [String] {
        guard !needle.isEmpty else { return [] }
        return messages.filter { message in
            let words = ([message.isUser ? message.plainText : message.shareText]
                + message.attachmentPreviews.map(\.name)).joined(separator: "\n")
            return words.localizedCaseInsensitiveContains(needle)
        }
        .map(\.id)
    }

    /// The current match's id and its 1-based position.
    func current(in matches: [String]) -> (id: String, position: Int)? {
        guard !matches.isEmpty else { return nil }
        let index = max(0, matches.count - 1 - fromEnd)
        return (matches[index], index + 1)
    }

    /// Moves to the next (1) or previous (-1) match, wrapping round.
    mutating func step(_ delta: Int, count: Int) {
        guard count > 0 else { return }
        let index = max(0, count - 1 - fromEnd)
        let next = ((index + delta) % count + count) % count
        fromEnd = count - 1 - next
    }
}
