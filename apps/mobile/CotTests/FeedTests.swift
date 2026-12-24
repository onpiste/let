@testable import Cot
import XCTest

@MainActor
final class FeedTests: XCTestCase {
    func testDecodesAPageOfStories() throws {
        let json = JSONValue.parse(
            #"{"items":[{"id":7,"topic":"AI","title":"T","summary":"S","url":"https://a.example/","source":"Example","image":null,"publishedAt":null,"foundAt":"2026-12-24T08:00:00.000Z","liked":true}],"next":7}"#
        ) ?? .null
        let page = try json.decoded(as: FeedPage.self)
        XCTAssertEqual(page.next, 7)
        let item = try XCTUnwrap(page.items.first)
        XCTAssertTrue(item.liked)
        XCTAssertNil(item.image)
        XCTAssertTrue(item.byline.hasPrefix("Example · "))
    }

    func testFeedEventsUpdateTheStatus() {
        let store = ChatStore(token: { nil })
        store.handleNotice(JSONValue.parse(
            #"{"type":"feed","status":{"topics":["AI"],"guidance":"","refreshing":true,"refreshedAt":null,"problem":null,"unseen":3}}"#
        ) ?? .null)
        XCTAssertEqual(store.feed?.unseen, 3)
        XCTAssertEqual(store.feed?.text, "Looking for new stories…")
        XCTAssertNil(store.notice)
    }

    func testTimeJustNow() throws {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let now = try XCTUnwrap(formatter.date(from: "2026-12-24T08:00:30.000Z"))
        XCTAssertEqual(FeedTime.ago("2026-12-24T08:00:00.000Z", now: now), "just now")
        XCTAssertEqual(FeedTime.ago("nonsense", now: now), "")
    }
}
