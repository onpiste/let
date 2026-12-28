import Foundation

/// A scheduled task (ScheduledTask in @runlet/shared tasks.ts).
struct ScheduledTask: Decodable, Identifiable, Equatable {
    struct Schedule: Decodable, Equatable {
        let kind: String
        let at: String?
        let cron: String?
        let seconds: Int?
    }

    let id: String
    /// A few words naming the task; shown instead of the instruction.
    let title: String
    let description: String
    let schedule: Schedule
    let nextRun: String?
    let paused: Bool

    private static func date(_ iso: String?) -> Date? {
        guard let iso else { return nil }
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.date(from: iso)
    }

    private static func time(_ date: Date) -> String {
        date.formatted(date: .omitted, time: .shortened)
    }

    private var nextRunDate: Date? {
        Self.date(nextRun)
    }

    /// How often it runs, and its time of day where the schedule tells.
    private var repeats: (text: String, time: String?) {
        switch schedule.kind {
        case "once":
            let time = Self.date(schedule.at)?.formatted(date: .abbreviated, time: .shortened)
            return ("Once", time)
        case "cron":
            let cron = schedule.cron ?? ""
            // The offset on the day it runs, which daylight saving may change.
            let day = nextRunDate ?? Date()
            let offset = TimeZone.current.secondsFromGMT(for: day) / 60
            guard let found = TaskRepeat(cron: cron, utcOffsetMinutes: offset) else {
                return ("Repeats (\(cron))", nil)
            }
            let time = Calendar.current.date(
                bySettingHour: found.minutes / 60,
                minute: found.minutes % 60,
                second: 0,
                of: day
            )
            return (found.text, time.map(Self.time))
        default:
            let seconds = schedule.seconds ?? 0
            let text = seconds >= 60 && seconds % 60 == 0
                ? "Every \(seconds / 60) min"
                : "Every \(seconds) s"
            return (text, nil)
        }
    }

    /// The line under the title, "6:30 AM · Weekdays". The day is in the
    /// section's header, so only a paused one-off, which has none, gives its
    /// date. Mirrors `lib/tasks.ts` on the web.
    var subtitle: String {
        let (text, time) = repeats
        guard let when = nextRunDate.map(Self.time) ?? time else { return text }
        return "\(when) · \(text)"
    }

    /// The section it is listed under: "Today", "Tomorrow", "Thursday, Dec 24"
    /// (with the year if not this one) or "Paused".
    var dayText: String {
        guard let date = nextRunDate else { return "Paused" }
        let calendar = Calendar.current
        if calendar.isDateInToday(date) {
            return "Today"
        }
        if calendar.isDateInTomorrow(date) {
            return "Tomorrow"
        }
        let style = Date.FormatStyle.dateTime.weekday(.wide).month(.abbreviated).day()
        return calendar.isDate(date, equalTo: Date(), toGranularity: .year)
            ? date.formatted(style)
            : date.formatted(style.year())
    }
}

/// Tasks under the day they next run, in the server's order; paused last.
struct TaskDay: Identifiable {
    let title: String
    var tasks: [ScheduledTask]
    var id: String {
        title
    }

    static func group(_ tasks: [ScheduledTask]) -> [TaskDay] {
        var groups: [TaskDay] = []
        for task in tasks {
            let title = task.dayText
            if let index = groups.firstIndex(where: { $0.title == title }) {
                groups[index].tasks.append(task)
            } else {
                groups.append(TaskDay(title: title, tasks: [task]))
            }
        }
        return groups
    }
}
