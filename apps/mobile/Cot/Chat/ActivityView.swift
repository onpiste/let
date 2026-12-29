import SwiftUI

/// Behind the assistant's avatar, everything about the assistant rather than
/// the chat, top to bottom: who it is (and changing that), what waits for the
/// user's yes, its tasks and mail, what it did for each reply of the open chat
/// (thinking and tool calls, which the chat leaves out), and what it may do
/// and use. Mirrors `activity-panel.tsx`.
struct ActivityView: View {
    let store: ChatStore
    let user: User
    let auth: AuthModel
    /// Puts text in the message box (a task's Edit).
    let onDraft: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    /// The sheet open over this one.
    @State private var destination: Destination?
    /// How many scheduled tasks there are; nil until counted.
    @State private var tasks: Int?
    @State private var showsAll = false

    private enum Destination: Identifiable {
        case tasks, inbox, settings(SettingsSection)

        var id: String {
            switch self {
            case .tasks: "tasks"
            case .inbox: "inbox"
            case let .settings(section): section.title
            }
        }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    AssistantHeader(store: store)
                    approvals
                    links
                    if !store.researchJobs.isEmpty {
                        title("In progress")
                        ResearchView(jobs: store.researchJobs)
                    }
                    activity
                    permissions
                }
                .padding(.horizontal, Space.page)
                .padding(.bottom, Space.xl)
            }
            .scrollDismissesKeyboard(.interactively)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Close", systemImage: "xmark") { dismiss() }
                        .labelStyle(.iconOnly)
                }
            }
            .navigationBarTitleDisplayMode(.inline)
        }
        .task { await countTasks() }
        .sheet(item: $destination, onDismiss: { Task { await countTasks() } }, content: sheet)
    }

    @ViewBuilder private func sheet(_ destination: Destination) -> some View {
        switch destination {
        case .tasks:
            TasksView(store: store) { draft in
                onDraft(draft)
                dismiss()
            }
        case .inbox:
            // "Ask Cot" started a chat: show it.
            InboxView(store: store, openID: nil) { dismiss() }
        case let .settings(section):
            SettingsView(user: user, auth: auth, section: section)
        }
    }

    @ViewBuilder private var approvals: some View {
        let calls = store.messages.pendingApprovals
        if !calls.isEmpty {
            title("Waiting for you")
            ForEach(calls, id: \.callID) { call in
                ToolChipView(
                    call: call, labels: store.mcp?.toolLabels ?? [:],
                    onApproval: store.respond(toApproval:approved:)
                )
                .padding(.vertical, Space.sm)
            }
        }
    }

    /// The assistant's own places, each with how many (activity-links.tsx).
    @ViewBuilder private var links: some View {
        link("Scheduled tasks", icon: "calendar", to: .tasks) {
            if let tasks {
                Text("\(tasks)").foregroundStyle(Color.muted)
            }
        }
        link("Inbox", icon: "envelope", to: .inbox) {
            if store.unreadEmails > 0 {
                Text("\(store.unreadEmails) unread")
                    .fontWeight(.semibold)
                    .foregroundStyle(.tint)
            }
        }
    }

    /// The latest entries at first, so a long chat leaves the rows below in
    /// reach (`RECENT` in activity-panel.tsx).
    @ViewBuilder private var activity: some View {
        let entries = ActivityEntry.entries(store.messages)
        ForEach(ActivityDay.days(showsAll ? entries : Array(entries.prefix(10)))) { day in
            title(day.group.label)
            ForEach(day.entries) { entry in
                ActivityRow(
                    entry: entry, group: day.group,
                    running: store.busy && entry.id == store.messages.last?.id,
                    toolLabels: store.mcp?.toolLabels ?? [:]
                )
            }
        }
        if !showsAll, entries.count > 10 {
            Button { showsAll = true } label: {
                HStack(spacing: Space.sm) {
                    Text("Show all activity")
                    Spacer(minLength: Space.sm)
                    Text("\(entries.count)").foregroundStyle(Color.muted)
                }
                .padding(.vertical, Space.md)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }

    @ViewBuilder private var permissions: some View {
        title("Permissions and knowledge")
        if let settings = store.settings {
            ApprovalModePicker(store: store, saved: settings.approvalMode)
        }
        ForEach(SettingsSection.allCases, id: \.self) { section in
            link(section.title, to: .settings(section)) {
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Color.muted)
            }
        }
    }

    private func title(_ text: String) -> some View {
        Text(text)
            .font(.footnote.weight(.semibold))
            .foregroundStyle(Color.muted)
            .padding(.top, Space.md)
            .padding(.bottom, Space.xs)
            .accessibilityAddTraits(.isHeader)
    }

    private func link(
        _ label: String, icon: String? = nil, to target: Destination,
        @ViewBuilder value: () -> some View
    ) -> some View {
        let value = value()
        return Button { destination = target } label: {
            HStack(spacing: Space.sm) {
                if let icon {
                    Image(systemName: icon)
                }
                Text(label)
                Spacer(minLength: Space.sm)
                value
            }
            .padding(.vertical, Space.md)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func countTasks() async {
        do {
            tasks = try await store.tasks().count
        } catch {
            DevLog.warn("chat", "Counting tasks failed: \(error.localizedDescription)")
        }
    }
}
