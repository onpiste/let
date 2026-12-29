import XCTest

/// One swipe does one thing: the drawer, a row's actions, swipe to reply and
/// scrolling share the screen and must not set each other off. Runs on
/// `GestureFixture` (Cot/Chat/GestureFixture.swift).
@MainActor
final class SwipeTests: XCTestCase {
    private var app = XCUIApplication()

    override func setUp() async throws {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launchArguments = ["-gestureFixture"]
        app.launch()
        XCTAssertTrue(app.staticTexts["status"].waitForExistence(timeout: 10))
    }

    /// Waits for the status line, so a late or animated change still counts;
    /// long, because reading it alone takes seconds on a busy CI Mac.
    private func expectStatus(
        _ drawer: String, reply: String = "none", action: String = "none",
        file: StaticString = #filePath, line: UInt = #line
    ) {
        let status = app.staticTexts["status"]
        let expected = "drawer \(drawer), reply \(reply), action \(action)"
        let match = expectation(
            for: NSPredicate(format: "label == %@", expected), evaluatedWith: status
        )
        let result = XCTWaiter.wait(for: [match], timeout: 10)
        XCTAssertEqual(
            result, .completed, "got \(status.label), not \(expected)", file: file, line: line
        )
    }

    private func drag(_ start: XCUICoordinate, by offset: CGVector) {
        start.press(
            forDuration: 0.05, thenDragTo: start.withOffset(offset),
            withVelocity: .default, thenHoldForDuration: 0.1
        )
    }

    private func center(_ element: XCUIElement) -> XCUICoordinate {
        element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    }

    private func openDrawer() {
        app.buttons["Open history"].tap()
        expectStatus("open")
    }

    private var row: XCUIElement {
        app.buttons["chat-3"].firstMatch
    }

    // MARK: The drawer

    func testSwipingARowShowsItsActionsAndKeepsTheDrawerOpen() {
        openDrawer()
        drag(center(row), by: CGVector(dx: -140, dy: 0))
        XCTAssertTrue(app.buttons["Archive"].waitForExistence(timeout: 2))
        expectStatus("open")
    }

    func testAFullSwipeOnARowDeletesNothing() {
        openDrawer()
        let start = row.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5))
        drag(start, by: CGVector(dx: -row.frame.width * 0.9, dy: 0))
        XCTAssertTrue(app.buttons["Delete"].waitForExistence(timeout: 2))
        expectStatus("open")
    }

    func testSwipingTheDimmedChatClosesTheDrawer() {
        openDrawer()
        let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.96, dy: 0.5))
        drag(start, by: CGVector(dx: -200, dy: 0))
        expectStatus("closed")
    }

    func testSwipingTheHeaderClosesTheDrawer() {
        openDrawer()
        // On a button: its far end leaves the most room to the left.
        drag(center(app.buttons["Search chats"]), by: CGVector(dx: -200, dy: 0))
        expectStatus("closed")
    }

    func testSwipingTheFooterClosesTheDrawerWithoutPressingIt() {
        openDrawer()
        let start = app.buttons["Settings"]
            .coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5))
        drag(start, by: CGVector(dx: -200, dy: 0))
        expectStatus("closed")
    }

    func testAnEdgeSwipeOpensTheDrawerAndQuotesNothing() {
        let edge = app.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5))
            .withOffset(CGVector(dx: 6, dy: 0))
        drag(edge, by: CGVector(dx: 250, dy: 0))
        expectStatus("open")
    }

    // MARK: Messages

    func testAPullThatDriftsQuotesTheMessageWithoutScrolling() {
        let message = app.staticTexts["message-4"]
        let other = app.staticTexts["message-1"]
        let before = other.frame.minY
        // Up, where the list has room to scroll and would stay scrolled.
        drag(center(message), by: CGVector(dx: 150, dy: -50))
        expectStatus("closed", reply: "4")
        XCTAssertEqual(other.frame.minY, before, accuracy: 1)
    }

    func testAVerticalDragOnAMessageOnlyScrolls() {
        let message = app.staticTexts["message-4"]
        let before = message.frame.minY
        drag(center(message), by: CGVector(dx: 40, dy: -200))
        expectStatus("closed")
        XCTAssertLessThan(message.frame.minY, before - 100)
    }
}
