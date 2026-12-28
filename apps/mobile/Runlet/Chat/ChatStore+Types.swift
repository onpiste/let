import Foundation

/// The values ChatStore shows: the turn's status, the in-app banner and the
/// messages waiting for the turn to end.
extension ChatStore {
    enum Status { case ready, submitted, streaming }

    struct Notice: Identifiable, Equatable {
        /// What it is about, which picks its icon (`NOTICE_ICONS` in
        /// notice-toast.tsx).
        enum Kind {
            case reminder, research, email, warning

            var symbol: String {
                switch self {
                case .reminder: "clock"
                case .research: "magnifyingglass"
                case .email: "envelope"
                case .warning: "exclamationmark.triangle"
                }
            }
        }

        let id = UUID()
        let kind: Kind
        let title: String
        let text: String
        /// A new email's id: tapping the banner opens it in the inbox.
        var emailID: Int?
        /// What tapping it opens otherwise (`Push.open`), e.g. a task's
        /// result at `/chats/<id>/<message>`; nil just dismisses it.
        var path: String?
    }

    /// A message on its way out. One written while the assistant was still
    /// answering waits, and goes out with the others when the turn ends.
    struct Queued: Identifiable, Equatable {
        let id = UUID()
        let text: String
        let attachments: [Attachment]
        /// The message it replies to, if any.
        let replyTo: ReplyQuote?
    }
}
