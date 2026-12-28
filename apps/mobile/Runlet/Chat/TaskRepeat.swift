import Foundation

/// How often a cron runs in words, and at which minute of the user's day; nil
/// for one with no short description. The server runs crons in UTC, so the
/// time and the weekdays move by the user's offset. Mirrors `cronRepeat` in
/// @runlet/shared tasks.ts.
struct TaskRepeat: Equatable {
    let text: String
    let minutes: Int

    private static let days = [
        "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"
    ]

    init?(cron: String, utcOffsetMinutes: Int) {
        let fields = cron.split(whereSeparator: \.isWhitespace).map(String.init)
        guard fields.count == 5, fields[3] == "*",
              let minute = Int(fields[0]), (0 ... 59).contains(minute),
              let hour = Int(fields[1]), (0 ... 23).contains(hour)
        else { return nil }

        let local = hour * 60 + minute + utcOffsetMinutes
        let shift = Int((Double(local) / 1440).rounded(.down))
        minutes = local - shift * 1440

        let date = fields[2]
        let day = fields[4]
        if date != "*" {
            guard Int(date) != nil, day == "*" else { return nil }
            text = "Every month"
        } else if day == "*" {
            text = "Every day"
        } else {
            guard let utcDays = Self.weekdays(day) else { return nil }
            text = Self.describe(Set(utcDays.map { ($0 + shift + 7) % 7 }))
        }
    }

    private static func describe(_ runs: Set<Int>) -> String {
        if runs.count == 7 {
            return "Every day"
        }
        if runs == Set(1 ... 5) {
            return "Weekdays"
        }
        let names = runs.sorted().map { days[$0] }
        return names.count == 1
            ? "Every \(names[0])"
            : names.map { String($0.prefix(3)) }.joined(separator: ", ")
    }

    /// The days a cron weekday field names, or nil if it isn't a plain list.
    private static func weekdays(_ field: String) -> Set<Int>? {
        var result = Set<Int>()
        for part in field.split(separator: ",", omittingEmptySubsequences: false) {
            let ends = part.split(separator: "-", omittingEmptySubsequences: false)
                .map { weekday(String($0)) }
            guard ends.count <= 2, let from = ends[0], let last = ends[ends.count - 1],
                  from <= last
            else { return nil }
            result.formUnion((from ... last).map { $0 % 7 })
        }
        return result
    }

    /// A cron weekday, 0 to 7 (0 and 7 are Sunday) or a name such as `MON`.
    private static func weekday(_ text: String) -> Int? {
        if let number = Int(text) {
            return (0 ... 7).contains(number) ? number : nil
        }
        return days.firstIndex { $0.prefix(3).lowercased() == text.lowercased() }
    }
}
