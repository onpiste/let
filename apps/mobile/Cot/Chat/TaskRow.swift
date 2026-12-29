import SwiftUI

/// One task: its title over its time and repeat. Tapping it shows what it
/// does and its buttons. Mirrors `task-card.tsx`.
struct TaskRow: View {
    let task: ScheduledTask
    let expanded: Bool
    let onTap: () -> Void
    let onEdit: () -> Void
    /// Pauses a running task or resumes a paused one.
    let onToggle: () -> Void
    let onDelete: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Space.sm) {
            Button(action: onTap) { heading }
                .buttonStyle(.plain)
                .accessibilityHint(expanded ? "Hides the details" : "Shows the details")
            if expanded {
                // Dimmed when paused, but not the Resume button.
                Text(task.description).font(.subheadline)
                    .opacity(task.paused ? 0.6 : 1)
                HStack(spacing: Space.lg) {
                    Button("Edit", action: onEdit)
                    Button(task.paused ? "Resume" : "Pause", action: onToggle)
                    Button("Delete", role: .destructive, action: onDelete)
                }
                .font(.subheadline)
                .buttonStyle(.borderless)
                .padding(.top, Space.xxs)
            }
        }
    }

    private var heading: some View {
        HStack(spacing: Space.md) {
            VStack(alignment: .leading, spacing: Space.xxs) {
                Text(task.title).fontWeight(.semibold).lineLimit(2)
                Text(task.subtitle).font(.footnote).foregroundStyle(Color.muted)
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            Image(systemName: "chevron.right")
                .font(.caption.weight(.semibold))
                .foregroundStyle(Color.muted)
                .rotationEffect(.degrees(expanded ? 90 : 0))
                .accessibilityHidden(true)
        }
        .opacity(task.paused ? 0.6 : 1)
        .contentShape(Rectangle())
    }
}
