@testable import Runlet
import XCTest

/// The same cases as `packages/shared/src/send-echo.test.ts`.
final class SendEchoTests: XCTestCase {
    private let start = Date(timeIntervalSince1970: 1000)

    private func repeats(
        _ sent: String, _ next: String, previous: String = "", after: TimeInterval = 1.5
    ) -> Bool {
        SendEcho(text: sent, at: start)
            .repeats(previous: previous, next: next, now: start.addingTimeInterval(after))
    }

    func testCatchesDictationWritingTheMessageBack() {
        XCTAssertTrue(repeats("明天早上提醒我开会", "明天早上提醒我开会"))
        XCTAssertTrue(repeats("明天早上提醒我开会", "明天早上提醒我开会。"))
        XCTAssertTrue(repeats("明天早上提醒我开会", "明天早上提醒我开会 好"))
        XCTAssertTrue(
            repeats("remind me to call mum tomorrow", "Remind me to call Mum tomorrows.")
        )
    }

    func testLeavesTheNextMessageAlone() {
        XCTAssertFalse(repeats("明天早上提醒我开会", "明"))
        XCTAssertFalse(repeats("明天早上提醒我开会", "谢谢"))
        XCTAssertFalse(repeats("yes", "yet"))
        XCTAssertFalse(repeats("1", "1"))
    }

    func testOnlyLooksAtAnEmptiedBoxShortlyAfterASend() {
        XCTAssertFalse(repeats("明天早上开会", "明天早上开会", previous: "明"))
        XCTAssertFalse(repeats("明天早上开会", "明天早上开会", after: 4))
    }

    func testCommitWindowIsShort() {
        let echo = SendEcho(text: "nihao", at: start)
        XCTAssertTrue(echo.isCommit(now: start.addingTimeInterval(0.2)))
        XCTAssertFalse(echo.isCommit(now: start.addingTimeInterval(0.6)))
    }
}
