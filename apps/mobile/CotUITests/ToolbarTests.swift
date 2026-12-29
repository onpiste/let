import XCTest

/// Every button of the chat's top bar, and every tab, is on screen and works: iOS may drop
/// what it can't lay out in a bar, or cut its text short, without a word. Runs on `ToolbarFixture`
/// (Cot/Chat/ToolbarFixture.swift).
@MainActor
final class ToolbarTests: XCTestCase {
    func testEveryButtonShowsAndWorks() {
        let app = XCUIApplication()
        app.launchArguments = ["-toolbarFixture"]
        app.launch()
        let status = app.staticTexts["status"]
        XCTAssertTrue(status.waitForExistence(timeout: 10))

        // Kept in the result bundle, to look at the bar itself.
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = "toolbar"
        shot.lifetime = .keepAlways
        add(shot)

        let buttons = [
            ("History", "history"), ("Cot, Connected", "assistant"), ("New chat", "new")
        ]
        for (label, action) in buttons {
            let button = app.buttons[label].firstMatch
            guard button.waitForExistence(timeout: 2), button.isHittable else {
                XCTFail("\(label) is not on screen")
                continue
            }
            button.tap()
            XCTAssertEqual(status.label, "tapped \(action)")
        }
        for (label, word) in [
            ("Chat", "Chat"), ("Feed, 1 new", "Feed"), ("Mail, 12 unread", "Mail"), ("Tasks", "Tasks")
        ] {
            let button = app.buttons[label].firstMatch
            XCTAssertTrue(button.isHittable)
            // Room for the word at its full width (`MainTabs`).
            let font = UIFont.systemFont(
                ofSize: UIFont.preferredFont(forTextStyle: .caption1).pointSize,
                weight: .medium
            )
            let full = (word as NSString).size(withAttributes: [.font: font]).width
            XCTAssertGreaterThanOrEqual(button.frame.width, full - 1, "\(word) is cut short")
        }
    }
}
