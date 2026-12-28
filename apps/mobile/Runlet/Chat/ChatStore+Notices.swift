import UIKit

/// The server's `reminder`, `research` and `email` events (ServerEvent in @runlet/shared),
/// shown as the in-app banner, plus `research-jobs`, the running research,
/// `inbox`, the unread count after mail was read or archived, and `feed`,
/// the feed's status.
extension ChatStore {
    func handleNotice(_ frame: JSONValue) {
        switch frame["type"]?.string {
        case "reminder":
            if let text = frame["description"]?.string {
                present(Notice(kind: .reminder, title: "Reminder", text: text, path: frame["path"]?.string))
            }
        case "research":
            if let topic = frame["topic"]?.string {
                let title = frame["ok"]?.bool == true ? "Research ready" : "Research failed"
                present(Notice(kind: .research, title: title, text: topic, path: frame["path"]?.string))
            }
        case "research-jobs":
            handleResearchJobs(frame)
        case "inbox":
            handleUnread(frame)
        case "feed":
            handleFeed(frame)
        case "email":
            handleUnread(frame)
            // Spam the assistant sorted out stays in the inbox without a banner.
            let category = frame["category"]?.string
            if let subject = frame["subject"]?.string, category != "ignore" {
                let from = frame["from"]?.string ?? "Someone"
                let sender = frame["trusted"]?.bool == false ? "\(from) (unknown sender)" : from
                let detail = frame["summary"]?.string ?? subject
                let action = category == "action"
                present(Notice(
                    kind: action ? .warning : .email,
                    title: action ? "Email needs action" : "New email",
                    text: "\(sender): \(detail)",
                    emailID: frame["id"]?.number.map { Int($0) }
                ))
            }
        default:
            break
        }
    }

    private func present(_ notice: Notice) {
        self.notice = notice
        // In the foreground the banner in the app is enough; in the
        // background the server's push already shows it, if it sends one.
        if UIApplication.shared.applicationState != .active, !Push.serverSends {
            Reminders.notify(
                title: notice.title,
                body: notice.text,
                path: notice.path ?? notice.emailID.map { "/inbox/\($0)" }
            )
        }
    }
}
