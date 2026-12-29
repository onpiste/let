import SwiftUI

/// The assistant's avatar in a disc (an emoji or initials from settings, else
/// the spark), ringed while it works. Mirrors `assistant-avatar.tsx`.
struct AssistantAvatar: View {
    let avatar: String
    let busy: Bool
    var large = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var size: CGFloat {
        large ? 88 : 26
    }

    var body: some View {
        ZStack {
            Circle().fill(Color(.secondarySystemBackground))
            Circle().strokeBorder(Color(.systemGray4), lineWidth: 1)
            if avatar.isEmpty {
                CotMark()
                    .fill(Glow.gradient)
                    .frame(width: large ? 40 : 16, height: large ? 40 : 16)
            } else {
                Text(avatar)
                    .font(.system(size: large ? 40 : 13)) // design-ok: drawn as a picture
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
            }
        }
        .frame(width: size, height: size)
        .background {
            if busy {
                ring
            }
        }
        .accessibilityHidden(true)
    }

    /// Breathes while the assistant works; still with Reduce Motion.
    @ViewBuilder private var ring: some View {
        let circle = Circle()
            .fill(Color.brand.opacity(0.45))
            .frame(width: size + 6, height: size + 6)
        if reduceMotion {
            circle
        } else {
            circle.phaseAnimator([0.0, 1.0]) { view, opacity in
                view.opacity(opacity)
            } animation: { _ in
                .easeInOut(duration: 0.8)
            }
        }
    }
}

extension ChatStore {
    /// On a reply in the open chat, or on Deep Research, which goes on
    /// between replies.
    var working: Bool {
        busy || !researchJobs.isEmpty
    }

    /// What waits behind the avatar: unread mail and approvals.
    var waitingCount: Int {
        unreadEmails + messages.pendingApprovals.count
    }

    /// The line under the avatar, and its button's label (`assistantStatus`).
    var statusText: String {
        if !connected { return "Reconnecting…" }
        return working ? "Working…" : "Connected"
    }
}
