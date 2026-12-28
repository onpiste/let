import Foundation

/// The assistant's askUser question, read from its tool call's input, and the
/// answer sent back as the tool's output. Mirrors `ask-user.ts` in
/// @runlet/shared (askUserInput, askUserOutput, askUserAnswerText).
struct AskUserQuestion: Equatable {
    static let toolName = "askUser"

    // ASK_USER_LIMITS
    private static let questionLimit = 500
    private static let optionLimit = 6
    private static let labelLimit = 80
    private static let descriptionLimit = 200
    static let otherLimit = 1000

    struct Option: Equatable {
        let label: String
        let description: String?
    }

    let question: String
    let options: [Option]
    let multiSelect: Bool

    private static func text(_ value: JSONValue?, _ limit: Int) -> String {
        String((value?.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines).prefix(limit))
    }

    /// Nil until the input carries a question; malformed options are dropped.
    init?(input: JSONValue?) {
        let question = Self.text(input?["question"], Self.questionLimit)
        guard !question.isEmpty else { return nil }
        var options: [Option] = []
        for item in input?["options"]?.array ?? [] {
            if options.count == Self.optionLimit { break }
            let label = Self.text(item["label"], Self.labelLimit)
            guard !label.isEmpty, !options.contains(where: { $0.label == label }) else { continue }
            let description = Self.text(item["description"], Self.descriptionLimit)
            options.append(Option(label: label, description: description.isEmpty ? nil : description))
        }
        self.question = question
        self.options = options
        multiSelect = input?["multiSelect"]?.bool == true
    }

    /// The tool output for these picks and typed text; nil with nothing to send.
    func output(picked: [String], other: String) -> JSONValue? {
        let offered = picked.filter { label in options.contains { $0.label == label } }
        let answers = multiSelect ? offered : Array(offered.prefix(1))
        let typed = String(other.trimmingCharacters(in: .whitespacesAndNewlines).prefix(Self.otherLimit))
        guard !answers.isEmpty || !typed.isEmpty else { return nil }
        var output: [String: JSONValue] = ["answers": .array(answers.map(JSONValue.string))]
        if !typed.isEmpty { output["other"] = .string(typed) }
        return .object(output)
    }

    /// The answer as one line, for the answered card.
    static func answerText(_ output: JSONValue?) -> String {
        let answers = (output?["answers"]?.array ?? []).compactMap(\.string)
        let other = (output?["other"]?.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return (answers + (other.isEmpty ? [] : [other])).joined(separator: ", ")
    }
}
