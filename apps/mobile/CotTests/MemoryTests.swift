@testable import Cot
import XCTest

/// The memory list as listMemories sends it (memory.ts `MemoryItem`).
final class MemoryTests: XCTestCase {
    func testMemoryDecodesWithItsDate() throws {
        let json = #"[{"id":3,"content":"Likes tea","createdAt":"2026-12-11T09:30:00Z"}]"#
        let memories = try JSONDecoder().decode([MemoryItem].self, from: Data(json.utf8))
        XCTAssertEqual(memories.first?.id, 3)
        XCTAssertEqual(memories.first?.content, "Likes tea")
        XCTAssertEqual(memories.first?.date, ISO8601DateFormatter().date(from: "2026-12-11T09:30:00Z"))
    }
}
