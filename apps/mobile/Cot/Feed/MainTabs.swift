import SwiftUI
import UIKit

/// The app's two main pages.
enum MainTab: CaseIterable {
    case chat, feed

    var label: String {
        switch self {
        case .chat: "Chat"
        case .feed: "Feed"
        }
    }
}

/// The switch between them, in the middle of the toolbar. A dot marks new
/// stories in the feed. Mirrors `main-tabs.tsx`.
struct MainTabs: View {
    @Binding var tab: MainTab
    let unseen: Int

    var body: some View {
        // Tighter where the bar is full: a small iPhone away from the main
        // chat has three buttons beside it.
        ViewThatFits(in: .horizontal) {
            tabs(padding: Space.lg)
            tabs(padding: Space.sm)
        }
    }

    private func tabs(padding: CGFloat) -> some View {
        HStack(spacing: 0) {
            ForEach(MainTab.allCases, id: \.self) { item in
                Button { show(item) } label: { label(item, padding: padding) }
                    .buttonStyle(.plain)
                    .accessibilityLabel(hasDot(item) ? "Feed, \(unseen) new" : item.label)
                    .accessibilityAddTraits(item == tab ? .isSelected : [])
            }
        }
        .padding(Space.xxs)
        .background(Color(.systemGray5), in: Capsule())
    }

    private func label(_ item: MainTab, padding: CGFloat) -> some View {
        Text(item.label)
            .font(.subheadline.weight(.medium))
            // Whole words: a full bar would cut them to "…".
            .fixedSize()
            .foregroundStyle(item == tab ? .primary : Color.muted)
            .lineLimit(1)
            .padding(.horizontal, padding)
            .padding(.vertical, Space.xs)
            .background {
                if item == tab {
                    Capsule().fill(Color(.systemBackground))
                }
            }
            .overlay(alignment: .topTrailing) {
                if hasDot(item) {
                    Circle()
                        .fill(Color.brand)
                        .frame(width: 6, height: 6)
                        .offset(x: -6, y: 5)
                }
            }
            .touchTarget(from: 28, .vertical)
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
