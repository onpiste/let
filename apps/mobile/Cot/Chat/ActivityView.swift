import SwiftUI

/// Behind the assistant's avatar: who it is, whether it is working, and what
/// it did for each reply of the open chat (thinking and tool calls, which the
/// chat leaves out), newest first by day. Mirrors `activity-panel.tsx`.
struct ActivityView: View {
    let store: ChatStore
    @Environment(\.dismiss) private var dismiss

    private var name: String {
        store.settings?.assistantName ?? "Cot"
    }

    var body: some View {
        let days = ActivityDay.days(ActivityEntry.entries(store.messages))
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    header
                    if days.isEmpty {
                        Text("Nothing yet. What \(name) thinks and does for your replies in this chat shows up here.")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(days) { day in
                        Text(day.group.label)
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(.secondary)
                            .padding(.top, Space.md)
                            .padding(.bottom, Space.xs)
                            .accessibilityAddTraits(.isHeader)
                        ForEach(day.entries) { entry in
                            ActivityRow(
                                entry: entry, group: day.group,
                                running: store.busy && entry.id == store.messages.last?.id,
                                toolLabels: store.mcp?.toolLabels ?? [:]
                            )
                        }
                    }
                }
                .padding(.horizontal, Space.page)
                .padding(.bottom, Space.xl)
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Close", systemImage: "xmark") { dismiss() }
                        .labelStyle(.iconOnly)
                }
            }
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    private var header: some View {
        VStack(spacing: Space.xxs) {
            AssistantAvatar(avatar: store.settings?.assistantAvatar ?? "", busy: store.busy, large: true)
                .padding(.bottom, Space.md)
            Text(name).font(.title3.weight(.semibold))
            HStack(spacing: Space.sm) {
                Circle()
                    .fill(store.connected ? Color.ok : Color.warn)
                    .frame(width: 8, height: 8)
                Text(store.statusText)
            }
            .font(.subheadline)
            .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.bottom, Space.lg)
    }
}

/// One reply's activity: what it was about, its latest step and the time;
/// opened, every step. Mirrors `activity-row.tsx`.
private struct ActivityRow: View {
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
                        Text(summary).font(.subheadline).foregroundStyle(.secondary)
                        Text(meta).font(.caption).foregroundStyle(.tertiary)
                    }
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    Image(systemName: open ? "chevron.down" : "chevron.right")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.secondary)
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
