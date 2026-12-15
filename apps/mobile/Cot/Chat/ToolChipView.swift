import SwiftUI

private let toolTitles: [String: String] = [
    "remember": "Saved to memory",
    "forget": "Removed from memory",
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
    "browserBack": "Went back in browser"
]

/// A tool call as a chip, with Approve / Reject when the tool asks first.
/// Mirrors tool-chip.tsx.
struct ToolChipView: View {
    let call: ToolCall
    let labels: [String: String]
    let onApproval: (String, Bool) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Circle()
                    .fill(call.isDone ? .green : call.isFailed ? .red : .orange)
                    .frame(width: 8, height: 8)
                Text(toolTitles[call.name] ?? labels[call.name] ?? call.name)
                    .font(.footnote.weight(.medium))
                if !call.detail.isEmpty {
                    Text("· \(call.detail)")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(Color(.secondarySystemBackground), in: Capsule())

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
                HStack(spacing: 12) {
                    Button("Approve") { onApproval(id, true) }
                        .buttonStyle(.borderedProminent)
                    Button("Reject", role: .destructive) { onApproval(id, false) }
                        .buttonStyle(.bordered)
                }
                .controlSize(.small)
            }
        }
    }
}
