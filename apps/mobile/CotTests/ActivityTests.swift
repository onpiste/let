@testable import Cot
import XCTest

/// The same cases as activity.test.ts in @cot/shared.
final class ActivityTests: XCTestCase {
    private let thought: JSONValue = .object(["type": .string("reasoning"), "text": .string("Hmm")])

    private func text(_ value: String) -> JSONValue {
        .object(["type": .string("text"), "text": .string(value)])
    }

    private func tool(_ name: String, _ state: String = "output-available") -> JSONValue {
        .object([
            "type": .string("tool-\(name)"), "toolCallId": .string(name), "state": .string(state)
        ])
    }

    private func reply(_ parts: [JSONValue], id: String = "a") -> ChatMessage {
        ChatMessage(id: id, role: "assistant", parts: parts)
    }

    func testPlaces() {
        func place(_ part: JSONValue) -> MessageItem.Place? {
            reply([part]).items.first?.place
        }
        XCTAssertEqual(place(text("Hi")), .chat)
        XCTAssertNil(place(text(" ")))
        XCTAssertEqual(place(thought), .activity)
        XCTAssertEqual(place(tool("searchWeb")), .activity)
        XCTAssertEqual(place(tool("runCommand", "approval-requested")), .chat)
        XCTAssertEqual(place(tool("runCommand", "approval-responded")), .activity)
        XCTAssertEqual(place(tool("askUser", "input-available")), .chat)
        XCTAssertEqual(place(tool("sendEmail")), .chat)
        XCTAssertEqual(place(tool("createArtifact")), .chat)
        XCTAssertEqual(place(tool("createArtifact", "output-error")), .activity)
        XCTAssertEqual(place(tool("browserScreenshot")), .chat)
        XCTAssertEqual(place(tool("browserScreenshot", "input-available")), .activity)
    }

    func testAReplyWithOnlyActivityShowsItOnceSettled() {
        XCTAssertEqual(reply([thought, tool("searchWeb"), text("Done")]).chatItems(settled: true).count, 1)
        XCTAssertTrue(reply([tool("searchWeb")]).chatItems(settled: false).isEmpty)
        XCTAssertEqual(reply([tool("searchWeb")]).chatItems(settled: true).count, 1)
    }

    func testWorkingUnseenUntilTheChatMoves() {
        XCTAssertTrue(reply([]).isWorkingUnseen)
        XCTAssertTrue(reply([text("Let me look"), tool("searchWeb")]).isWorkingUnseen)
        XCTAssertFalse(reply([tool("searchWeb"), text("It")]).isWorkingUnseen)
        XCTAssertTrue(reply([tool("searchWeb"), text("")]).isWorkingUnseen)
        XCTAssertFalse(reply([tool("createArtifact", "input-streaming")]).isWorkingUnseen)
        XCTAssertTrue(reply([tool("createArtifact")]).isWorkingUnseen)
    }

    func testPendingApprovalsOfTheLatestReply() {
        let ask: JSONValue = .object([
            "type": .string("tool-runCommand"), "toolCallId": .string("t"),
            "state": .string("approval-requested"), "approval": .object(["id": .string("x")])
        ])
        let waiting = reply([thought, ask])
        XCTAssertEqual([waiting].pendingApprovals.map(\.callID), ["t"])
        let next = ChatMessage(id: "u", role: "user", parts: [text("Never mind")])
        XCTAssertTrue([waiting, next].pendingApprovals.isEmpty)
    }

    func testEntriesAreNewestFirstUnderWhatTheyAnswer() {
        let entries = ActivityEntry.entries([
            reply([thought], id: "a0"),
            ChatMessage(id: "u1", role: "user", parts: [text("Read this\nplease")]),
            reply([thought, text("Ok")], id: "a1"),
            ChatMessage(id: "u2", role: "user", parts: [text("Thanks")]),
            reply([text("Sure")], id: "a2")
        ])
        XCTAssertEqual(entries.map(\.id), ["a1", "a0"])
        XCTAssertEqual(entries.map(\.title), ["Read this", "Background work"])
        XCTAssertEqual(entries.first?.steps.count, 1)
        XCTAssertEqual(ActivityDay.days(entries).map(\.group), [.older])
    }
}
