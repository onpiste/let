import SwiftUI

/// One reply's activity: what it was about, its latest step and the time;
/// opened, every step. Mirrors `activity-row.tsx`.
struct ActivityRow: View {
    let entry: ActivityEntry
    let group: ChatGroup
    /// The reply is still being worked on.
    let running: Bool
    let toolLabels: [String: String]
    @State private var open = false

    /// The latest step in one line: the tool and its argument, or how a
    /// thought starts.
    private var summary: String {
        switch entry.steps.last {
        case let .reasoning(_, text, _)?:
            return text.trimmingCharacters(in: .whitespacesAndNewlines)
        case let .tool(_, call)?:
            let title = call.title(toolLabels)
            return call.detail.isEmpty ? title : "\(title) · \(call.detail)"
        default:
            return ""
        }
    }

    private var meta: String {
        var parts: [String] = running ? ["Working…"] : []
        if let date = entry.date {
            parts.append(group.rowTime(date))
        }
        parts.append(entry.steps.count == 1 ? "1 step" : "\(entry.steps.count) steps")
        return parts.joined(separator: " · ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button {
                withAnimation(Motion.moving(.snappy)) { open.toggle() }
            } label: {
                HStack(spacing: Space.sm) {
                    VStack(alignment: .leading, spacing: Space.xxs) {
                        Text(entry.title).font(.body.weight(.medium))
                        Text(summary).font(.subheadline).foregroundStyle(Color.muted)
                        Text(meta).font(.caption).foregroundStyle(Color.muted)
                    }
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    Image(systemName: open ? "chevron.down" : "chevron.right")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Color.muted)
                }
                .padding(.vertical, Space.md)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityValue(open ? "Expanded" : "Collapsed")
            if open {
                steps
            }
        }
    }

    private var steps: some View {
        VStack(alignment: .leading, spacing: Space.block) {
            ForEach(entry.steps) { step in
                switch step {
                case let .reasoning(_, text, streaming):
                    ReasoningView(text: text, streaming: running && streaming)
                case let .tool(_, call):
                    // Approvals wait in the chat, so nothing here asks for one.
                    ToolChipView(call: call, labels: toolLabels, onApproval: { _, _ in })
                case .text:
                    EmptyView()
                }
            }
        }
        .padding(.bottom, Space.md)
    }
}
