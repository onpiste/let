@testable import Cot
import XCTest

final class SidePanTests: XCTestCase {
    func testOnlyAMostlySidewaysMoveHasADirection() {
        XCTAssertEqual(SidePanDirection(dx: 20, dy: 5), .right)
        XCTAssertEqual(SidePanDirection(dx: -20, dy: 5), .left)
        XCTAssertNil(SidePanDirection(dx: 20, dy: 18))
        XCTAssertNil(SidePanDirection(dx: 3, dy: -20))
        XCTAssertNil(SidePanDirection(dx: 0, dy: 0))
    }

    private func isOpen(_ distance: CGFloat, _ projected: CGFloat, wasOpen: Bool) -> Bool {
        DrawerSwipe.isOpen(
            after: SidePanEnd(distance: distance, projected: projected),
            wasOpen: wasOpen, width: 300
        )
    }

    func testTheDrawerChangesSidesOnALongPullOrAFling() {
        XCTAssertTrue(isOpen(120, 120, wasOpen: false))
        XCTAssertTrue(isOpen(40, 200, wasOpen: false))
        XCTAssertFalse(isOpen(-120, -120, wasOpen: true))
        XCTAssertFalse(isOpen(-40, -200, wasOpen: true))
    }

    func testAShortPullSpringsBack() {
        XCTAssertFalse(isOpen(40, 60, wasOpen: false))
        XCTAssertTrue(isOpen(-40, -60, wasOpen: true))
    }
}
