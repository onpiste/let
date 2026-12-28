@testable import Runlet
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

    /// Everything sent while the assistant was busy goes out together, for
    /// one reply (use-send-queue.ts).
    func testMessagesSentDuringAReplyGoOutTogether() {
        let store = ChatStore(token: { nil })
        store.send("one")
        store.send("two")
        store.send("three")
        XCTAssertEqual(store.messages.map(\.plainText), ["one"])
        XCTAssertEqual(store.queue.map(\.text), ["two", "three"])

        store.handle(response(id: "r", chunk: #"{"type":"start","messageId":"a"}"#))
        store.handle(response(id: "r", chunk: "", done: true))

        XCTAssertTrue(store.queue.isEmpty)
        XCTAssertEqual(store.messages.filter(\.isUser).map(\.plainText), ["one", "two", "three"])
        XCTAssertEqual(store.status, .submitted)
    }

    /// Keep in step with `withoutWithdrawn` in send-queue.test.ts.
    func testOnlyTextOrAToolCallAnswers() {
        func reply(_ parts: String) -> Bool? {
            JSONValue.parse(#"{"id":"a","role":"assistant","parts":[\#(parts)]}"#)
                .flatMap(ChatMessage.init(json:))?.hasAnswered
        }
        XCTAssertEqual(reply(""), false)
        XCTAssertEqual(reply(#"{"type":"reasoning","text":"Hmm"}"#), false)
        XCTAssertEqual(reply(#"{"type":"text","text":"Hi"}"#), true)
        XCTAssertEqual(
            reply(#"{"type":"tool-runCode","toolCallId":"c","state":"input-available"}"#), true
        )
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

    func testTheMainChatIsNamedButNotOfferedToContinue() throws {
        let json = JSONValue.parse(
            #"{"chats":[{"id":"a","title":"Trip","updatedAt":"2026-10-27T04:41:34.123Z","active":false}],"next":null,"pinned":[{"id":"m","title":"Main chat","updatedAt":"2026-10-28T04:41:34.123Z","active":true,"main":true,"pinned":true}]}"#
        )
        let page = try XCTUnwrap(json).decoded(as: ChatPage.self)

        XCTAssertEqual(page.mainChatID, "m")
        XCTAssertEqual(page.chatToContinue(openID: nil)?.id, "a")
    }
}

final class ScheduledTaskTests: XCTestCase {
    func testDecodesAPausedRepeatingTask() throws {
        let json = JSONValue.parse(
            #"[{"id":"t","title":"Report","description":"Report","schedule":{"kind":"cron","cron":"0 9 * * 1"},"nextRun":null,"paused":true}]"#
        )
        let tasks = try XCTUnwrap(json).decoded(as: [ScheduledTask].self)

        XCTAssertEqual(tasks[0].dayText, "Paused")
        XCTAssertTrue(tasks[0].subtitle.contains(" · Every "))
    }

    func testGroupsTasksByDay() {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        func task(_ id: String, _ date: Date?) -> ScheduledTask {
            ScheduledTask(
                id: id,
                title: id,
                description: id,
                schedule: .init(kind: "interval", at: nil, cron: nil, seconds: 1800),
                nextRun: date.map { formatter.string(from: $0) },
                paused: date == nil
            )
        }
        let now = Date()
        let days = TaskDay.group([
            task("a", now),
            task("b", now),
            task("c", Calendar.current.date(byAdding: .day, value: 1, to: now)),
            task("d", nil)
        ])

        XCTAssertEqual(days.map(\.title), ["Today", "Tomorrow", "Paused"])
        XCTAssertEqual(days[0].tasks.map(\.id), ["a", "b"])
    }
}

/// Keep in step with `cronRepeat` in packages/shared/src/tasks.test.ts.
final class TaskRepeatTests: XCTestCase {
    private func text(_ cron: String, offset: Int = 0) -> String? {
        TaskRepeat(cron: cron, utcOffsetMinutes: offset)?.text
    }

    func testDescribesCommonCrons() {
        let daily = TaskRepeat(cron: "30 14 * * *", utcOffsetMinutes: -480)
        XCTAssertEqual(daily?.text, "Every day")
        XCTAssertEqual(daily?.minutes, 390)
        XCTAssertEqual(text("0 3 * * 2-6", offset: -480), "Weekdays")
        XCTAssertEqual(text("0 20 * * 0", offset: 480), "Every Monday")
        XCTAssertEqual(text("0 9 * * MON,wed,5"), "Mon, Wed, Fri")
        XCTAssertEqual(text("0 9 1 * *"), "Every month")
    }

    func testGivesUpOnOtherCrons() {
        for cron in ["*/5 * * * *", "0 9,18 * * *", "0 9 1 1 *", "0 9 1 * 1", "0 9 * * 1-5/2", ""] {
            XCTAssertNil(text(cron), cron)
        }
    }
}
