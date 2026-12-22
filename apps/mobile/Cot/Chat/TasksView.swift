import SwiftUI

/// Every scheduled task by title and time. Tap one for what it does, how it
/// repeats and its buttons (Edit opens the chat with a draft); swipe to
/// pause, resume or delete. Mirrors `tasks-page.tsx`.
struct TasksView: View {
    let store: ChatStore
    let onEdit: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var tasks: [ScheduledTask]?
    @State private var error: String?
    /// The task whose details are showing.
    @State private var expanded: String?

    var body: some View {
        NavigationStack {
            List {
                if let error {
                    Text(error).font(.footnote).foregroundStyle(.red)
                }
                if tasks?.isEmpty == true {
                    Text("No tasks yet.").foregroundStyle(.secondary)
                }
                ForEach(tasks ?? []) { task in
                    // Folded to title and time; tap for the details and
                    // buttons, as on the web (task-card.tsx).
                    VStack(alignment: .leading, spacing: Space.sm) {
                        HStack(alignment: .firstTextBaseline, spacing: Space.sm) {
                            Text(task.title).fontWeight(.semibold).lineLimit(1)
                            Spacer()
                            Text(task.timeText).font(.caption).foregroundStyle(.secondary)
                        }
                        .opacity(task.paused ? 0.6 : 1)
                        if expanded == task.id {
                            // Dimmed when paused, but not the Resume button.
                            Group {
                                Text(task.description).font(.subheadline)
                                Text(task.scheduleText).font(.caption).foregroundStyle(.secondary)
                            }
                            .opacity(task.paused ? 0.6 : 1)
                            HStack(spacing: Space.lg) {
                                Button("Edit") {
                                    onEdit("Change the task \"\(task.title)\" (id \(task.id)): ")
                                    dismiss()
                                }
                                Button(task.paused ? "Resume" : "Pause") { toggle(task) }
                                Button("Delete", role: .destructive) { delete(task) }
                            }
                            .font(.subheadline)
                            .buttonStyle(.borderless)
                            .padding(.top, Space.xxs)
                        }
                    }
                    .contentShape(Rectangle())
                    .onTapGesture {
                        withAnimation(.snappy) { expanded = expanded == task.id ? nil : task.id }
                    }
                    .swipeActions {
                        Button("Delete", role: .destructive) { delete(task) }
                        Button(task.paused ? "Resume" : "Pause") { toggle(task) }
                            .tint(.orange)
                    }
                }
            }
            .overlay {
                if tasks == nil, error == nil {
                    ProgressView()
                }
            }
            .navigationTitle("Tasks")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } } }
            .task { await run { try await store.tasks() } }
        }
    }

    private func toggle(_ task: ScheduledTask) {
        Task {
            await run {
                task.paused
                    ? try await store.resumeTask(task.id)
                    : try await store.pauseTask(task.id)
            }
        }
    }

    private func delete(_ task: ScheduledTask) {
        Task { await run { try await store.deleteTask(task.id) } }
    }

    private func run(_ action: () async throws -> [ScheduledTask]) async {
        do {
            tasks = try await action()
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}
