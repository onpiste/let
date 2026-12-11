@testable import Cot
import XCTest

/// Find, read aloud, export and attachment order: the same cases as
/// messages.test.ts in @cot/shared.
@MainActor
final class ChatToolsTests: XCTestCase {
    private func text(_ id: String, _ role: String, _ body: String) -> ChatMessage {
        ChatMessage(id: id, role: role, parts: [.object(["type": .string("text"), "text": .string(body)])])
    }

    func testFindStartsAtTheNewestMatchAndWraps() throws {
        let messages = [
            text("u1", "user", "Paris trip"),
            text("a1", "assistant", "Paris is lovely"),
            text("u2", "user", "And Rome?")
        ]
        var find = ChatFind(query: "paris")
        let matches = find.matches(in: messages)
        XCTAssertEqual(matches, ["u1", "a1"])
        XCTAssertEqual(find.current(in: matches)?.id, "a1")
        find.step(1, count: matches.count)
        XCTAssertEqual(find.current(in: matches)?.id, "u1")
        find.step(-1, count: matches.count)
        XCTAssertEqual(find.current(in: matches)?.position, 2)
    }

    func testSpeakableTextDropsMarkdown() {
        let spoken = Speech.speakable(
            "## Title\n\nSee [the docs](https://x.y) and **bold** `code`.\n\n```js\nx()\n```\n- one"
        )
        XCTAssertEqual(spoken, "Title\nSee the docs and bold code.\none")
    }

    func testExportWritesTurnsWithAttachments() {
        let user = ChatMessage(
            id: "u", role: "user",
            parts: [
                .object(["type": .string("file"), "filename": .string("map.png"), "mediaType": .string("image/png")]),
                .object(["type": .string("text"), "text": .string("Where?")])
            ]
        )
        let markdown = ChatExport.markdown(title: "Trip", messages: [user, text("a", "assistant", "**Here**")])
        XCTAssertEqual(markdown, "# Trip\n\n### You\n\n📎 map.png\n\nWhere?\n\n### Assistant\n\n**Here**\n")
    }

    func testAttachmentsAreListedInPartOrder() {
        let message = ChatMessage(
            id: "u", role: "user",
            parts: [
                .object(["type": .string("file"), "filename": .string("a.png")]),
                .object(["type": .string("text"), "text": .string("<file name=\"b.txt\">\nB\n</file>\n")]),
                .object(["type": .string("file"), "filename": .string("c.pdf")])
            ]
        )
        XCTAssertEqual(message.attachmentNames, ["a.png", "b.txt", "c.pdf"])
    }

    func testFeedbackIsReadFromMetadata() {
        var message = text("a", "assistant", "Hi")
        XCTAssertNil(message.feedback)
        message.extra["metadata"] = .object(["feedback": .string("good")])
        XCTAssertEqual(message.feedback, "good")
    }
}
