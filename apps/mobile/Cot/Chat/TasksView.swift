import SwiftUI

/// Every scheduled task under the day it next runs. Tap one for what it does
/// and its buttons (Edit opens the chat with a draft); swipe to
/// pause, resume or delete. Mirrors `tasks-page.tsx`.
struct TasksView: View {
    let store: ChatStore
    /// The Tasks tab rather than a sheet, so there is nothing to close.
    var isTab = false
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
                    Text(error).font(.footnote).foregroundStyle(Color.danger)
                }
                if tasks?.isEmpty == true {
                    Text("No tasks yet.").foregroundStyle(Color.muted)
                }
                ForEach(TaskDay.group(tasks ?? [])) { day in
                    Section {
                        ForEach(day.tasks) { row($0) }
                    } header: {
                        Text(day.title).textCase(nil).foregroundStyle(Color.muted)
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
            .toolbar {
                if !isTab {
                    ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } }
                }
            }
            .task { await run { try await store.tasks() } }
        }
    }

    private func row(_ task: ScheduledTask) -> some View {
        TaskRow(
            task: task,
            expanded: expanded == task.id,
            onTap: {
                withAnimation(Motion.moving(.snappy)) { expanded = expanded == task.id ? nil : task.id }
            },
            onEdit: {
                onEdit("Change the task \"\(task.title)\" (id \(task.id)): ")
                if !isTab {
                    dismiss()
                }
            },
            onToggle: { toggle(task) },
            onDelete: { delete(task) }
        )
        .swipeActions {
            Button("Delete", role: .destructive) { delete(task) }
            Button(task.paused ? "Resume" : "Pause") { toggle(task) }
                .tint(.orange) // design-ok: a system swipe action, its label drawn white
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
