import Foundation

/// Recognizes the keyboard writing a sent message back into the emptied box.
/// `repeats` mirrors `isSendEcho` in `packages/shared/src/send-echo.ts`.
struct SendEcho {
    let text: String
    let at: Date

    /// Anything this soon after a tap on send is the keyboard committing what
    /// it still held; it needn't match (pinyin becomes hanzi as it commits).
    func isCommit(now: Date = Date()) -> Bool {
        now.timeIntervalSince(at) < 0.5
    }

    /// System dictation still running at the send writes its whole transcript
    /// back, for up to a few seconds. Typing starts from one character, so
    /// only text landing at once in an empty box and repeating the message
    /// counts.
    func repeats(previous: String, next: String, now: Date = Date()) -> Bool {
        guard previous.isEmpty, now.timeIntervalSince(at) <= 3 else { return false }
        let before = Self.spoken(text)
        guard before.count >= 2 else { return false }
        let same = zip(before, Self.spoken(next)).prefix { $0 == $1 }.count
        // The last words may be revised, so most of the message is enough.
        return Double(same) >= Double(before.count) * 0.8
    }

    /// Letters and digits only: dictation revises punctuation and capitals.
    private static func spoken(_ text: String) -> [Character] {
        text.lowercased().filter { $0.isLetter || $0.isNumber }.map { $0 }
    }
}
