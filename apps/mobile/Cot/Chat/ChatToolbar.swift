import SwiftUI

/// The chat page's top bar: history, the way back to the main chat (from any
/// other) and the assistant on the left, Chat / Feed in the middle, new chat
/// on the right. Mirrors `topbar.tsx`.
///
/// Each button is a toolbar item of its own: iOS 26 draws an item as one
/// button, so of several in an `HStack` only the first shows
/// (`ToolbarTests`).
struct ChatToolbar: ToolbarContent {
    @Binding var tab: MainTab
    let unseen: Int
    let assistant: AssistantButton
    let onHistory: () -> Void
    /// Nil while the main chat is the open one.
    let onMain: (() -> Void)?
    let onNewChat: () -> Void

    var body: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            Button("History", systemImage: "clock", action: onHistory)
                .labelStyle(.iconOnly)
                .keyboardShortcut("k", modifiers: .command)
        }
        if let onMain {
            ToolbarItem(placement: .topBarLeading) {
                Button("Main chat", systemImage: "house", action: onMain)
                    .labelStyle(.iconOnly)
            }
        }
        ToolbarItem(placement: .topBarLeading) { assistant }
        ToolbarItem(placement: .principal) {
            MainTabs(tab: $tab, unseen: unseen)
        }
        ToolbarItem(placement: .topBarTrailing) {
            Button("New chat", systemImage: "square.and.pencil", action: onNewChat)
                .keyboardShortcut("o", modifiers: [.command, .shift])
        }
    }
}

/// The assistant's avatar with its connection and what waits behind it; opens
/// `ActivityView`. Mirrors `.avatar-btn` in topbar.tsx.
struct AssistantButton: View {
    let name: String
    let avatar: String
    let status: String
    let connected: Bool
    let busy: Bool
    let waiting: Int
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            AssistantAvatar(avatar: avatar, busy: busy)
                .overlay(alignment: .bottomTrailing) {
                    Circle()
                        .fill(connected ? Color.ok : Color.warn)
                        .frame(width: 8, height: 8)
                }
                // Room for the badge: the bar clips what sticks out.
                .frame(width: 36, height: 36)
                .overlay(alignment: .topTrailing) {
                    WaitingBadge(count: waiting)
                }
                .touchTarget(from: 36)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(name), \(status)")
        .accessibilityValue(waiting > 0 ? "\(waiting) waiting for you" : "")
    }
}
