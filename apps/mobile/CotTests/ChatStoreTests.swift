@testable import Cot
import UIKit
import XCTest

@MainActor
final class ChatStoreTests: XCTestCase {
    private func frame(_ text: String) -> JSONValue {
        JSONValue.parse(text) ?? .null
    }

    private func response(id: String, chunk: String, done: Bool = false) -> JSONValue {
        .object([
            "type": .string("cf_agent_use_chat_response"),
            "id": .string(id),
            "body": .string(chunk),
            "done": .bool(done)
        ])
    }

    func testStreamedReplyBecomesAnAssistantMessage() {
        let store = ChatStore(token: { nil })
        store
            .handle(
                frame(
                    #"{"type":"cf_agent_chat_messages","messages":[{"id":"u","role":"user","parts":[{"type":"text","text":"hi"}]}]}"#
                )
            )
        store.handle(response(id: "r", chunk: #"{"type":"start","messageId":"a"}"#))
        store.handle(response(id: "r", chunk: #"{"type":"text-start","id":"t"}"#))
        store.handle(response(id: "r", chunk: #"{"type":"text-delta","id":"t","delta":"Hello"}"#))
        XCTAssertEqual(store.status, .streaming)
        store.handle(response(id: "r", chunk: "", done: true))

        XCTAssertEqual(store.status, .ready)
        XCTAssertEqual(store.messages.map(\.id), ["u", "a"])
        XCTAssertEqual(store.messages[1].parts[0]["text"]?.string, "Hello")
    }

    /// After a tool approval the server streams the rest of the reply as a
    /// continuation whose `start` names no message; it once became a second
    /// copy of the reply.
    func testContinuationExtendsTheLastReply() {
        let store = ChatStore(token: { nil })
        store
            .handle(
                frame(
                    #"{"type":"cf_agent_chat_messages","messages":[{"id":"u","role":"user","parts":[{"type":"text","text":"hi"}]},{"id":"a","role":"assistant","parts":[{"type":"tool-updatePersona","toolCallId":"c","state":"approval-responded"}]}]}"#
                )
            )
        func continued(_ chunk: String, done: Bool = false) -> JSONValue {
            var value = response(id: "r2", chunk: chunk, done: done)
            value.set("continuation", .bool(true))
            return value
        }
        store.handle(continued(#"{"type":"start"}"#))
        store.handle(continued(#"{"type":"text-start","id":"t"}"#))
        store.handle(continued(#"{"type":"text-delta","id":"t","delta":"Done"}"#))
        store.handle(continued("", done: true))

        XCTAssertEqual(store.messages.map(\.id), ["u", "a"])
        XCTAssertEqual(store.messages[1].parts.count, 2)
        XCTAssertEqual(store.messages[1].parts[1]["text"]?.string, "Done")
    }

    func testServerListKeepsTheReplyThatIsStillStreaming() {
        let store = ChatStore(token: { nil })
        store.handle(response(id: "r", chunk: #"{"type":"start","messageId":"a"}"#))
        store.handle(response(id: "r", chunk: #"{"type":"text-start","id":"t"}"#))
        store.handle(response(id: "r", chunk: #"{"type":"text-delta","id":"t","delta":"Hi"}"#))
        store
            .handle(
                frame(
                    #"{"type":"cf_agent_chat_messages","messages":[{"id":"u","role":"user","parts":[]}]}"#
                )
            )

        XCTAssertEqual(store.messages.map(\.id), ["u", "a"])
        XCTAssertEqual(store.messages[1].parts[0]["text"]?.string, "Hi")
    }

    /// The socket dropped mid-reply and the reply finished meanwhile: on
    /// reconnect the server sends the transcript and says no stream is left.
    func testReplyThatEndedWhileDisconnectedFinishesTheTurn() {
        let store = ChatStore(token: { nil })
        store.handle(response(id: "r", chunk: #"{"type":"start","messageId":"a"}"#))
        store.handle(response(id: "r", chunk: #"{"type":"text-start","id":"t"}"#))
        store.handle(response(id: "r", chunk: #"{"type":"text-delta","id":"t","delta":"Hi"}"#))
        store
            .handle(
                frame(
                    #"{"type":"cf_agent_chat_messages","messages":[{"id":"u","role":"user","parts":[]},{"id":"a","role":"assistant","parts":[{"type":"text","text":"Hi there"}]}]}"#
                )
            )
        XCTAssertEqual(store.status, .streaming)
        store.handle(frame(#"{"type":"cf_agent_stream_resume_none","probeId":"p"}"#))

        XCTAssertEqual(store.status, .ready)
        XCTAssertEqual(store.messages.map(\.id), ["u", "a"])
        XCTAssertEqual(store.messages[1].parts[0]["text"]?.string, "Hi there")
    }
}

final class AttachmentTests: XCTestCase {
    func testTextFileIsInlinedAndShownAsAChip() throws {
        let attachment = try Attachment.make(name: "notes.csv", data: Data("a,b\n1,2".utf8))
        let message = ChatMessage.user(text: "Summarise", attachments: [attachment])

        XCTAssertEqual(message.plainText, "Summarise")
        XCTAssertEqual(message.attachmentNames, ["notes.csv"])
        // Quick Look opens the inline text, not the <file> wrapper.
        XCTAssertEqual(message.attachmentPreviews.first?.data, Data("a,b\n1,2".utf8))
        XCTAssertTrue(message.parts[0]["text"]?.string?.contains("a,b\n1,2") == true)
    }

    func testImageHasAPreview() throws {
        let png = try XCTUnwrap(
            UIGraphicsImageRenderer(size: CGSize(width: 4, height: 4)).image { _ in }.pngData()
        )
        let attachment = try Attachment.make(name: "dot.png", data: png)
        let message = ChatMessage.user(text: "", attachments: [attachment])

        XCTAssertNotNil(attachment.thumbnail)
        XCTAssertEqual(message.attachmentPreviews.first?.data, png)
        XCTAssertEqual(message.attachmentPreviews.first?.isImage, true)
    }

    func testUnsupportedFileIsRejected() {
        XCTAssertThrowsError(try Attachment.make(name: "archive.zip", data: Data([0, 1])))
    }

    func testTotalSizeIsCapped() throws {
        let big = Data(repeating: 0x61, count: Attachment.maxTotalBytes + 1)
        let attachment = try Attachment.make(name: "big.txt", data: big)
        XCTAssertThrowsError(try Attachment.check([attachment]))
    }
}

final class ChatSummaryTests: XCTestCase {
    func testDecodesTheServersList() throws {
        let json = JSONValue.parse(
            #"[{"id":"a","title":"Hello","updatedAt":"2026-10-28T04:41:34.123Z","active":true,"running":true},{"id":"b","title":"Old","updatedAt":"2026-10-27T04:41:34.123Z","active":false}]"#
        )
        let chats = try XCTUnwrap(json).decoded(as: [ChatSummary].self)

        XCTAssertEqual(chats.map(\.title), ["Hello", "Old"])
        XCTAssertTrue(chats[0].active)
        XCTAssertTrue(chats[0].running)
        XCTAssertFalse(chats[1].running)
    }
}

final class ScheduledTaskTests: XCTestCase {
    func testDecodesAPausedRepeatingTask() throws {
        let json = JSONValue.parse(
            #"[{"id":"t","title":"Report","description":"Report","schedule":{"kind":"cron","cron":"0 9 * * 1"},"nextRun":null,"paused":true}]"#
        )
        let tasks = try XCTUnwrap(json).decoded(as: [ScheduledTask].self)

        XCTAssertEqual(tasks[0].timeText, "Paused")
        XCTAssertEqual(tasks[0].scheduleText, "Repeats (0 9 * * 1)")
    }
}
