@testable import Runlet
import XCTest

final class ReplyBufferTests: XCTestCase {
    private let start = Date(timeIntervalSince1970: 1000)

    private func reply(_ text: String) -> ChatMessage {
        ChatMessage(
            id: "a", role: "assistant",
            parts: [.object(["type": .string("text"), "text": .string(text)])]
        )
    }

    func testFirstChunkShowsAndTheNextWait() {
        var buffer = ReplyBuffer()
        XCTAssertFalse(buffer.hold(reply("H"), now: start))
        XCTAssertTrue(buffer.hold(reply("He"), now: start.addingTimeInterval(0.01)))
        XCTAssertTrue(buffer.hold(reply("Hel"), now: start.addingTimeInterval(0.02)))
        XCTAssertEqual(buffer.take(now: start.addingTimeInterval(0.05)), reply("Hel"))
        XCTAssertNil(buffer.pending)
    }

    func testChunkAfterTheIntervalShowsAtOnce() {
        var buffer = ReplyBuffer()
        XCTAssertFalse(buffer.hold(reply("H"), now: start))
        XCTAssertFalse(buffer.hold(reply("Hi"), now: start.addingTimeInterval(0.06)))
    }

    func testHeldReplyReplacesItsShownVersion() {
        var buffer = ReplyBuffer()
        _ = buffer.hold(reply("H"), now: start)
        _ = buffer.hold(reply("Hi"), now: start.addingTimeInterval(0.01))
        let user = ChatMessage(id: "u", role: "user", parts: [])
        XCTAssertEqual(buffer.applied(to: [user, reply("H")]), [user, reply("Hi")])
        // Gone from the list (another chat opened): nothing to put back.
        XCTAssertEqual(buffer.applied(to: [user]), [user])
    }
}
