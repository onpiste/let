@testable import Runlet
import XCTest

/// The same cases as chat-path.test.ts in @runlet/shared.
final class ChatTargetTests: XCTestCase {
    func testReadsAChatAndAMessage() throws {
        let target = try XCTUnwrap(ChatTarget(path: "/chats/c1/m1"))
        XCTAssertEqual(target.chatID, "c1")
        XCTAssertEqual(target.messageID, "m1")
    }

    func testOpensAChatWithoutAMessage() throws {
        let target = try XCTUnwrap(ChatTarget(path: "/chats/c1"))
        XCTAssertEqual(target.chatID, "c1")
        XCTAssertNil(target.messageID)
    }

    func testUnescapesIDs() throws {
        let target = try XCTUnwrap(ChatTarget(path: "/chats/a%2Fb/x%20y"))
        XCTAssertEqual(target.chatID, "a/b")
        XCTAssertEqual(target.messageID, "x y")
    }

    func testIgnoresOtherPaths() {
        XCTAssertNil(ChatTarget(path: "/"))
        XCTAssertNil(ChatTarget(path: "/inbox/3"))
        XCTAssertNil(ChatTarget(path: "/chats/"))
        XCTAssertNil(ChatTarget(path: "/chats/%E0"))
    }
}
