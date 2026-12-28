@testable import Runlet
import XCTest

/// The same cases as ask-user.test.ts in @runlet/shared.
final class AskUserTests: XCTestCase {
    private func option(_ label: String, _ description: JSONValue? = nil) -> JSONValue {
        var object: [String: JSONValue] = ["label": .string(label)]
        if let description { object["description"] = description }
        return .object(object)
    }

    func testWaitsForAQuestion() {
        XCTAssertNil(AskUserQuestion(input: nil))
        XCTAssertNil(AskUserQuestion(input: .object(["options": .array([option("A")])])))
        XCTAssertNil(AskUserQuestion(input: .object(["question": .string("  ")])))
    }

    func testKeepsWellFormedOptions() throws {
        let question = try XCTUnwrap(AskUserQuestion(input: .object([
            "question": .string(" Which city? "),
            "options": .array([
                option("Paris", .string("Spring")),
                option("Paris"),
                option(""),
                .string("Rome"),
                option("Rome", .number(3))
            ]),
            "multiSelect": .string("yes")
        ])))
        XCTAssertEqual(question.question, "Which city?")
        XCTAssertEqual(question.options, [
            .init(label: "Paris", description: "Spring"),
            .init(label: "Rome", description: nil)
        ])
        XCTAssertFalse(question.multiSelect)
    }

    func testCapsTheNumberOfOptions() throws {
        let options = (0 ..< 10).map { option("\($0)") }
        let question = try XCTUnwrap(AskUserQuestion(input: .object([
            "question": .string("?"), "options": .array(options)
        ])))
        XCTAssertEqual(question.options.count, 6)
    }

    func testOutputKeepsOfferedPicks() throws {
        let input: [String: JSONValue] = ["question": .string("?"), "options": .array([option("A"), option("B")])]
        let single = try XCTUnwrap(AskUserQuestion(input: .object(input)))
        XCTAssertEqual(single.output(picked: ["X", "B", "A"], other: ""), .object(["answers": .array([.string("B")])]))
        XCTAssertNil(single.output(picked: [], other: " "))

        var multiInput = input
        multiInput["multiSelect"] = .bool(true)
        let multi = try XCTUnwrap(AskUserQuestion(input: .object(multiInput)))
        XCTAssertEqual(
            multi.output(picked: ["A", "B"], other: "  both "),
            .object(["answers": .array([.string("A"), .string("B")]), "other": .string("both")])
        )
    }

    func testAnswerTextJoinsPicksAndTypedAnswer() {
        let output: JSONValue = .object([
            "answers": .array([.string("A"), .number(2), .string("B")]), "other": .string("c")
        ])
        XCTAssertEqual(AskUserQuestion.answerText(output), "A, B, c")
        XCTAssertEqual(AskUserQuestion.answerText(.string("nope")), "")
    }
}
