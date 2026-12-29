import SwiftUI

/// The assistant's askUser question as a card: its options as buttons (one
/// tap answers a single choice; several are ticked, then sent, for a multi
/// choice) and a field for an answer of the user's own. Once answered it shows
/// the answer. Mirrors ask-user-card.tsx.
struct AskUserCardView: View {
    let question: AskUserQuestion
    /// The answer, once there is one.
    let output: JSONValue?
    /// Nil when the question can't be answered (now, or any more).
    let onAnswer: ((JSONValue) -> Void)?

    @State private var picked: [String] = []
    @State private var other = ""

    private var answer: String {
        AskUserQuestion.answerText(output)
    }

    private var open: Bool {
        onAnswer != nil && answer.isEmpty
    }

    private var ready: Bool {
        !picked.isEmpty || !other.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private func send(_ labels: [String], _ typed: String) {
        if let output = question.output(picked: labels, other: typed) {
            onAnswer?(output)
        }
    }

    private func choose(_ label: String) {
        guard question.multiSelect else { return send([label], "") }
        if let at = picked.firstIndex(of: label) {
            picked.remove(at: at)
        } else {
            picked.append(label)
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.md) {
            // Model output, shown as plain text.
            Text(verbatim: question.question)
                .font(.subheadline.weight(.medium))
            if !answer.isEmpty {
                Text(verbatim: "↳ \(answer)")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            } else {
                ForEach(question.options, id: \.label) { option in
                    optionButton(option)
                }
                if open {
                    HStack(spacing: Space.sm) {
                        TextField(question.options.isEmpty ? "Your answer" : "Something else…", text: $other)
                            .textFieldStyle(.roundedBorder)
                            .onSubmit { if ready { send(picked, other) } }
                        Button { send(picked, other) } label: { Text("Send").onAccent() }
                            .buttonStyle(.borderedProminent)
                            .controlSize(.small)
                            .disabled(!ready)
                    }
                }
            }
        }
        .padding(Space.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color(.systemGray4), lineWidth: 1))
    }

    private func optionButton(_ option: AskUserQuestion.Option) -> some View {
        let isPicked = picked.contains(option.label)
        return Button { choose(option.label) } label: {
            VStack(alignment: .leading, spacing: Space.xxs) {
                Text(verbatim: option.label)
                    .foregroundStyle(.primary)
                if let description = option.description {
                    Text(verbatim: description)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, Space.md)
            .padding(.vertical, Space.sm)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color(.systemBackground), in: RoundedRectangle(cornerRadius: 10))
            .overlay(
                RoundedRectangle(cornerRadius: 10)
                    .strokeBorder(isPicked ? Color.accentColor : Color(.systemGray4), lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
        .disabled(!open)
        .opacity(open ? 1 : 0.6)
        .accessibilityAddTraits(isPicked ? .isSelected : [])
    }
}
