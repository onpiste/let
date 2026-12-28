@testable import Runlet
import XCTest

/// The same cases as artifacts.test.ts in @runlet/shared.
final class ArtifactTests: XCTestCase {
    private func input(title: String = "  Budget\n2027 ", kind: String = "html", content: String = "<p>Hi</p>") -> JSONValue {
        .object(["title": .string(title), "kind": .string(kind), "content": .string(content)])
    }

    func testKeepsAValidArtifactWithItsTitleOnOneLine() throws {
        let artifact = try XCTUnwrap(Artifact(input: input()))
        XCTAssertEqual(artifact.title, "Budget 2027")
        XCTAssertEqual(artifact.kind, .html)
        XCTAssertEqual(artifact.document, "<p>Hi</p>")
    }

    func testRejectsMissingTitleUnknownKindEmptyOrOversizedContent() {
        XCTAssertNil(Artifact(input: input(title: " ")))
        XCTAssertNil(Artifact(input: input(kind: "pdf")))
        XCTAssertNil(Artifact(input: input(content: "\n")))
        XCTAssertNil(Artifact(input: input(content: String(repeating: "x", count: Artifact.contentLimit + 1))))
        XCTAssertNil(Artifact(input: .object(["title": .string("Budget")])))
        XCTAssertNil(Artifact(input: nil))
    }

    func testWrapsAnSVGInAPage() throws {
        let artifact = try XCTUnwrap(Artifact(input: input(kind: "svg", content: "<svg/>")))
        XCTAssertTrue(artifact.document.hasPrefix("<!doctype html>"))
        XCTAssertTrue(artifact.document.contains("<body><svg/></body>"))
    }

    func testFileNameSlugsTheTitle() throws {
        let report = try XCTUnwrap(Artifact(input: input(title: "Q3 Report: Café!", kind: "markdown", content: "#")))
        XCTAssertEqual(report.fileName, "q3-report-café.md")
        let stars = try XCTUnwrap(Artifact(input: input(title: "***", kind: "svg", content: "<svg/>")))
        XCTAssertEqual(stars.fileName, "artifact.svg")
    }

    func testHistoryGroupsCallsWithTheSameTitleAsVersions() {
        func call(_ id: String, _ title: String, _ content: String, state: String = "output-available") -> JSONValue {
            .object([
                "type": .string("tool-createArtifact"), "toolCallId": .string(id), "state": .string(state),
                "input": input(title: title, content: content)
            ])
        }
        let messages = [
            ChatMessage(id: "1", role: "assistant", parts: [.object(["type": .string("text")]), call("a", "Game", "v1")]),
            ChatMessage(id: "2", role: "assistant", parts: [call("b", "Chart", "c1"), call("c", "game", "v2")]),
            ChatMessage(id: "3", role: "assistant", parts: [call("d", "Game", "bad", state: "output-error")])
        ]
        let history = Artifact.history(in: messages)
        XCTAssertEqual(history["c"]?.index, 1)
        XCTAssertEqual(history["a"]?.versions.map(\.content), ["v1", "v2"])
        XCTAssertEqual(history["b"]?.versions.count, 1)
        XCTAssertNil(history["d"])
    }
}
