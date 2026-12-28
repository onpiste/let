@testable import Runlet
import XCTest

/// Same cases as `chat-groups.test.ts` on the web.
final class ChatGroupsTests: XCTestCase {
    private let calendar = Calendar(identifier: .gregorian)

    private func at(_ month: Int, _ day: Int, _ hour: Int = 12) -> Date {
        calendar.date(from: DateComponents(year: 2026, month: month, day: day, hour: hour))
            ?? .distantPast
    }

    private var now: Date { at(12, 7, 9) }

    func testBucketsByCalendarDayNotHoursAgo() {
        XCTAssertEqual(ChatGroup(at(12, 7, 0), now: now, calendar: calendar), .today)
        // Late last night is under 24 hours ago but still yesterday.
        XCTAssertEqual(ChatGroup(at(12, 6, 23), now: now, calendar: calendar), .yesterday)
        XCTAssertEqual(ChatGroup(at(12, 1), now: now, calendar: calendar), .week)
        XCTAssertEqual(ChatGroup(at(11, 20), now: now, calendar: calendar), .month)
        XCTAssertEqual(ChatGroup(at(10, 1), now: now, calendar: calendar), .older)
    }

    func testSlightlyFutureTimeIsToday() {
        XCTAssertEqual(ChatGroup(at(12, 8, 1), now: now, calendar: calendar), .today)
    }

    func testRunsKeepOrderAndSplitByGroup() throws {
        let chats = try [at(12, 7), at(12, 7, 8), at(12, 6), at(12, 2)].enumerated().map {
            try chat(id: "c\($0.offset)", updatedAt: $0.element)
        }
        let runs = ChatGroup.runs(chats, now: now, calendar: calendar)
        XCTAssertEqual(runs.map(\.group), [.today, .yesterday, .week])
        XCTAssertEqual(runs.map(\.chats.count), [2, 1, 1])
    }

    private func chat(id: String, updatedAt: Date) throws -> ChatSummary {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let json = """
        {"id":"\(id)","title":"t","updatedAt":"\(formatter.string(from: updatedAt))","active":false}
        """
        return try JSONDecoder().decode(ChatSummary.self, from: Data(json.utf8))
    }
}
