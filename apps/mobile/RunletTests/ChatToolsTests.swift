@testable import Runlet
import XCTest

/// Find, read aloud, export and attachment order: the same cases as
/// messages.test.ts in @runlet/shared.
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

    /// turns.test.ts `replyTruncated`: Continue shows only on a cut-off reply.
    func testTruncatedIsReadFromMetadata() {
        var message = text("a", "assistant", "Half a")
        XCTAssertFalse(message.truncated)
        message.extra["metadata"] = .object(["truncated": .bool(true)])
        XCTAssertTrue(message.truncated)
    }

    /// chats.test.ts `chatToContinue`: the newest other chat, pinned ones
    /// included; never the Tasks chat or an untitled one.
    func testChatToContinue() throws {
        let json = """
        {"next":null,
         "pinned":[{"id":"pinned","title":"p","updatedAt":"2026-11-02T10:00:00.000Z","active":false}],
         "chats":[
          {"id":"open","title":"o","updatedAt":"2026-11-03T10:00:00.000Z","active":false},
          {"id":"tasks","title":"Tasks","updatedAt":"2026-11-05T10:00:00.000Z","active":false,"tasks":true},
          {"id":"blank","title":" ","updatedAt":"2026-11-04T10:00:00.000Z","active":false},
          {"id":"older","title":"x","updatedAt":"2026-11-01T10:00:00.000Z","active":false}]}
        """
        let page = try JSONDecoder().decode(ChatPage.self, from: Data(json.utf8))
        XCTAssertEqual(page.chatToContinue(openID: "open")?.id, "pinned")
        XCTAssertEqual(page.chatToContinue(openID: "pinned")?.id, "open")
    }

    /// browser-link.test.ts `screenshotOf`: only a finished screenshot with a JPEG shows.
    func testScreenshotIsReadFromAFinishedCall() throws {
        func call(_ state: String, _ output: JSONValue) -> ToolCall? {
            ToolCall(
                part: .object([
                    "toolCallId": .string("t"),
                    "state": .string(state),
                    "output": output
                ]),
                name: "browserScreenshot"
            )
        }
        let shot: JSONValue = .object(["mediaType": .string("image/jpeg"), "data": .string("AQID")])
        XCTAssertEqual(try XCTUnwrap(call("output-available", shot)).screenshot, Data([1, 2, 3]))
        XCTAssertNil(call("input-available", shot)?.screenshot)
        XCTAssertNil(call("output-available", .string("text"))?.screenshot)
    }
}
