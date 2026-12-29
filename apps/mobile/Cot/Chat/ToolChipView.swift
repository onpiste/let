import SwiftUI

private let toolTitles: [String: String] = [
    "remember": "Saved to memory",
    "forget": "Removed from memory",
    "updatePersona": "Updated persona",
    "scheduleTask": "Reminder set",
    "getScheduledTasks": "Checked reminders",
    "cancelScheduledTask": "Reminder cancelled",
    "runCommand": "Ran command",
    "writeSandboxFile": "Wrote file",
    "readSandboxFile": "Read file",
    "browseWeb": "Opened web page",
    "searchWeb": "Searched the web",
    "deepResearch": "Started deep research",
    "searchKnowledge": "Searched knowledge base",
    "searchChats": "Searched earlier chats",
    "readChat": "Read earlier chat",
    "runCode": "Ran code",
    "useSkill": "Used skill",
    "codeTask": "Coding agent",
    "updateScheduledTask": "Task updated",
    "pauseScheduledTask": "Task paused",
    "resumeScheduledTask": "Task resumed",
    "sendEmail": "Email",
    "listEmails": "Checked inbox",
    "searchEmails": "Searched inbox",
    "readEmail": "Read email",
    "browserState": "Looked at your browser",
    "browserReadPage": "Read browser tab",
    "browserExtractTable": "Scraped table",
    "browserScreenshot": "Browser screenshot",
    "browserNavigate": "Opened page in browser",
    "browserOpenTab": "Opened browser tab",
    "browserSwitchTab": "Switched browser tab",
    "browserClick": "Clicked in browser",
    "browserType": "Typed in browser",
    "browserPressKey": "Pressed keys in browser",
    "browserScroll": "Scrolled browser",
    "browserBack": "Went back in browser",
    Artifact.tool: "Artifact"
]

/// Tools whose detail is a path or command, set in monospace on the chip.
private let codeDetail: Set = ["runCommand", "writeSandboxFile", "readSandboxFile"]

extension ToolCall {
    /// What the call did, in a few words (`toolTitle` in tool-labels.ts).
    func title(_ labels: [String: String]) -> String {
        toolTitles[name] ?? labels[name] ?? name
    }
}

/// A tool call as a chip that opens to show what it did (ToolDetailView),
/// with Approve / Reject when the tool asks first. Mirrors tool-chip.tsx.
struct ToolChipView: View {
    let call: ToolCall
    let labels: [String: String]
    let onApproval: (String, Bool) -> Void
    /// Answers an askUser question; nil when it can't be answered now.
    var onAnswer: ((String, JSONValue) -> Void)?

    /// Opened by the owner; a call that asks for approval starts open (and
    /// stays open once approved), so the whole command is read before it runs.
    @State private var open: Bool?

    /// The email draft already shows everything a sendEmail call holds,
    /// and the image everything a screenshot does.
    private var expandable: Bool {
        call.name != "sendEmail" && call.name != "browserScreenshot"
    }

    private var shown: Bool {
        expandable && (open ?? (call.approvalID != nil))
    }

    var body: some View {
        // A question is a card of its own, not a chip.
        if call.name == AskUserQuestion.toolName {
            if let question = AskUserQuestion(input: call.input) {
                AskUserCardView(
                    question: question,
                    output: call.isDone ? call.output : nil,
                    onAnswer: call.state == .inputAvailable ? answerThisCall : nil
                )
            }
        } else if call.name == Artifact.tool, !call.isFailed, let artifact = Artifact(input: call.input) {
            // Once its input is whole, an artifact shows as itself, not as a chip.
            ArtifactCardView(id: call.callID, artifact: artifact)
        } else {
            chip
        }
    }

    private var answerThisCall: ((JSONValue) -> Void)? {
        guard let onAnswer else { return nil }
        let id = call.callID
        return { onAnswer(id, $0) }
    }

    private var chip: some View {
        VStack(alignment: .leading, spacing: Space.sm) {
            Button {
                withAnimation(Motion.moving(.easeOut(duration: 0.15))) { open = !shown }
            } label: {
                HStack(spacing: Space.sm) {
                    Circle()
                        .fill(call.isFailed ? Color.danger : call.isDone ? Color.ok : Color.brand)
                        .frame(width: 8, height: 8)
                    Text(call.title(labels))
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(.secondary)
                        // The label never wraps; the detail truncates instead.
                        .lineLimit(1)
                        .fixedSize()
                    if !call.detail.isEmpty {
                        Text(call.detail)
                            .font(codeDetail.contains(call.name) ? .footnote.monospaced() : .footnote)
                            .foregroundStyle(.tertiary)
                            .lineLimit(1)
                    }
                    if expandable {
                        Image(systemName: shown ? "chevron.down" : "chevron.right")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.secondary)
                    }
                }
                // A plain row, not a pill, as on the web (tool-chip.tsx).
                .padding(.vertical, Space.xxs)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!expandable)
            .accessibilityValue(expandable ? (shown ? "Expanded" : "Collapsed") : "")

            if shown {
                ToolDetailView(call: call)
            }

            if call.name == "sendEmail", let input = call.input {
                EmailDraftView(input: input)
            }

            if let data = call.screenshot, let image = UIImage(data: data) {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
                    .frame(maxWidth: 360, alignment: .leading)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color(.separator)))
                    .accessibilityLabel("Screenshot of the browser tab")
            }

            if call.awaitsApproval, let id = call.approvalID {
                HStack(spacing: Space.md) {
                    Button { onApproval(id, true) } label: { Text("Approve").onAccent() }
                        .buttonStyle(.borderedProminent)
                    Button("Reject", role: .destructive) { onApproval(id, false) }
                        .buttonStyle(.bordered)
                }
                .controlSize(.small)
            }
        }
    }
}
