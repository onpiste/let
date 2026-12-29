import SwiftUI

/// How many things wait behind the avatar (unread mail, approvals), on its
/// edge; nothing when none do. Mirrors `.badge` in topbar.tsx.
struct WaitingBadge: View {
    let count: Int

    var body: some View {
        if count > 0 {
            Text(count > 99 ? "99+" : "\(count)")
                .font(.system(size: 10, weight: .semibold))
                .foregroundStyle(Color.onAccent)
                .padding(.horizontal, Space.xs)
                .frame(minWidth: 16, minHeight: 16)
                .background(Color.accentColor, in: Capsule())
                .fixedSize()
                .offset(x: 8, y: -6)
        }
    }
}
