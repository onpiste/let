import SwiftUI
import UIKit

/// The app's main pages.
enum MainTab: CaseIterable {
    case chat, feed, mail, tasks

    var label: String {
        switch self {
        case .chat: "Chat"
        case .feed: "Feed"
        case .mail: "Mail"
        case .tasks: "Tasks"
        }
    }

    var symbol: String {
        switch self {
        case .chat: "bubble.left"
        case .feed: "newspaper"
        case .mail: "envelope"
        case .tasks: "calendar"
        }
    }
}

/// The switch between them, at the foot of each; in the chat it sits under
/// the composer. A dot marks new stories in the feed, a number unread mail.
/// Mirrors `main-tabs.tsx`.
struct MainTabs: View {
    @Binding var tab: MainTab
    /// Stories in the feed not seen yet.
    let unseen: Int
    /// Unread mail.
    let unread: Int

    var body: some View {
        HStack(spacing: 0) {
            ForEach(MainTab.allCases, id: \.self) { item in
                Button { show(item) } label: { label(item) }
                    .buttonStyle(.plain)
                    .accessibilityLabel(accessibilityText(item))
                    .accessibilityAddTraits(item == tab ? .isSelected : [])
            }
        }
        .padding(.horizontal, Space.page)
        // Four labels share the width, so the largest text sizes don't fit.
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    private func label(_ item: MainTab) -> some View {
        VStack(spacing: Space.xxs) {
            Image(systemName: item.symbol)
                .font(.symbol)
                .frame(height: 20)
                .overlay(alignment: .topTrailing) {
                    if hasDot(item) {
                        Circle()
                            .fill(Color.brand)
                            .frame(width: 6, height: 6)
                            .offset(x: 4, y: -2)
                    }
                }
                // Grows away from the icon, however many digits.
                .overlay(alignment: .topLeading) {
                    if item == .mail {
                        WaitingBadge(count: unread).offset(x: 12, y: -6)
                    }
                }
            Text(item.label)
                .font(.caption.weight(.medium))
                .lineLimit(1)
        }
        .foregroundStyle(item == tab ? Color.accentColor : Color.muted)
        .frame(maxWidth: .infinity, minHeight: 48)
        .contentShape(Rectangle())
    }

    private func accessibilityText(_ item: MainTab) -> String {
        if hasDot(item) {
            return "\(item.label), \(unseen) new"
        }
        if item == .mail, unread > 0 {
            return "\(item.label), \(unread) unread"
        }
        return item.label
    }

    private func hasDot(_ item: MainTab) -> Bool {
        item == .feed && tab != .feed && unseen > 0
    }

    private func show(_ item: MainTab) {
        // The chat stays underneath, and so would its keyboard.
        UIApplication.shared.sendAction(
            #selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil
        )
        tab = item
    }
}
