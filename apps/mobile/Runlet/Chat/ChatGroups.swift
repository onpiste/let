import Foundation

/// Where a chat sits in the history list, by the calendar day of its last
/// change. Same buckets and labels as `chat-groups.ts` in `@runlet/shared`.
enum ChatGroup: String, CaseIterable {
    case today, yesterday, week, month, older

    var label: String {
        switch self {
        case .today: "Today"
        case .yesterday: "Yesterday"
        case .week: "Previous 7 days"
        case .month: "Previous 30 days"
        case .older: "Older"
        }
    }

    init(_ date: Date, now: Date = .now, calendar: Calendar = .current) {
        let days = calendar.dateComponents(
            [.day], from: calendar.startOfDay(for: date), to: calendar.startOfDay(for: now)
        ).day ?? 0
        // A clock a little ahead of the server's puts the newest chats "tomorrow".
        switch days {
        case ...0: self = .today
        case 1: self = .yesterday
        case 2 ..< 7: self = .week
        case 7 ..< 30: self = .month
        default: self = .older
        }
    }

    /// The time beside a title: its header already names the day, so today and
    /// yesterday show the time, the past week the weekday, older the date.
    func rowTime(_ date: Date) -> String {
        switch self {
        case .today, .yesterday: date.formatted(date: .omitted, time: .shortened)
        case .week: date.formatted(.dateTime.weekday(.abbreviated))
        case .month, .older:
            Calendar.current.isDate(date, equalTo: .now, toGranularity: .year)
                ? date.formatted(.dateTime.month(.abbreviated).day())
                : date.formatted(.dateTime.month(.abbreviated).day().year())
        }
    }

    /// Splits a newest-first list into runs of one group each.
    static func runs(
        _ chats: [ChatSummary], now: Date = .now, calendar: Calendar = .current
    ) -> [(group: ChatGroup, chats: [ChatSummary])] {
        var runs: [(group: ChatGroup, chats: [ChatSummary])] = []
        for chat in chats {
            let group = ChatGroup(chat.updatedAt, now: now, calendar: calendar)
            if runs.last?.group == group {
                runs[runs.count - 1].chats.append(chat)
            } else {
                runs.append((group, [chat]))
            }
        }
        return runs
    }
}
