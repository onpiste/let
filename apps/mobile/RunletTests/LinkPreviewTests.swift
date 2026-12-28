@testable import Runlet
import XCTest

/// Mirrors packages/shared/src/link-preview.test.ts.
final class LinkPreviewTests: XCTestCase {
    func testFindsLinksAndDropsPunctuation() {
        XCTAssertEqual(
            LinkPreview.links(in: "See https://example.com/a?b=1, and http://x.org/y."),
            ["https://example.com/a?b=1", "http://x.org/y"]
        )
    }

    func testReadsMarkdownLinksAndDedupes() {
        XCTAssertEqual(
            LinkPreview.links(in: "[Docs](https://docs.dev/x) or https://docs.dev/x"),
            ["https://docs.dev/x"]
        )
    }

    func testSkipsLocalHostsAndOtherSchemes() {
        XCTAssertEqual(LinkPreview.links(in: "http://localhost:3000 ftp://a.com"), [])
    }

    func testReplyCitingManySourcesGetsNoCards() {
        let many = "https://a.com https://b.com https://c.com https://d.com"
        XCTAssertEqual(
            LinkPreview.previewLinks(in: many, isUser: true),
            ["https://a.com", "https://b.com", "https://c.com"]
        )
        XCTAssertEqual(LinkPreview.previewLinks(in: many, isUser: false), [])
    }
}
