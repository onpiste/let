@testable import Runlet
import XCTest

final class SharedInboxTests: XCTestCase {
    /// XCTest makes a new instance per test, so each gets its own folder.
    private let root = FileManager.default.temporaryDirectory
        .appendingPathComponent(UUID().uuidString, isDirectory: true)

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: root)
    }

    func testSavedSharesAreTakenOnceInOrder() throws {
        try SharedInbox.save(text: "first", files: [], in: root)
        Thread.sleep(forTimeInterval: 0.01)
        let bytes = Data("hello".utf8)
        try SharedInbox.save(
            text: "second", files: [(name: "note.txt", isPhoto: false, data: bytes)], in: root
        )
        XCTAssertTrue(SharedInbox.hasPending(in: root))

        let taken = SharedInbox.takeAll(from: root)
        XCTAssertEqual(taken.map(\.text), ["first", "second"])
        XCTAssertEqual(taken[1].files.map(\.file.name), ["note.txt"])
        XCTAssertEqual(taken[1].files.first?.data, bytes)

        XCTAssertFalse(SharedInbox.hasPending(in: root))
        XCTAssertTrue(SharedInbox.takeAll(from: root).isEmpty)
    }

    func testAFolderStillBeingWrittenIsLeftAlone() throws {
        let partial = root.appendingPathComponent("1-partial", isDirectory: true)
        try FileManager.default.createDirectory(at: partial, withIntermediateDirectories: true)
        XCTAssertFalse(SharedInbox.hasPending(in: root))
        XCTAssertTrue(SharedInbox.takeAll(from: root).isEmpty)
    }

    func testMessageAddsSharedTextTheNoteLacks() {
        let link = "https://example.com/a"
        XCTAssertEqual(
            SharedInbox.message(note: " Summarize this ", shared: [link]),
            "Summarize this\n\n\(link)"
        )
        // The share sheet pre-filled the box with the shared text.
        XCTAssertEqual(SharedInbox.message(note: "Some quote", shared: ["Some quote"]), "Some quote")
        XCTAssertEqual(SharedInbox.message(note: "", shared: [link, ""]), link)
    }

    func testOpenURLUsesTheAppScheme() throws {
        let url = try XCTUnwrap(SharedInbox.openURL)
        XCTAssertEqual(url.host, "share")
        XCTAssertTrue(SharedInbox.isOpenURL(url))
        XCTAssertFalse(try SharedInbox.isOpenURL(XCTUnwrap(URL(string: "cot://auth/callback"))))
    }
}
