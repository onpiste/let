import SwiftUI

/// A light pull to the right on a message quotes it in the composer: the
/// message follows the finger, a reply arrow fades in behind it, a tick of
/// haptics marks the point of no return, and it springs back on release.
/// Mirrors `useSwipeReply` in use-swipe-reply.ts.
private struct SwipeToReply: ViewModifier {
    /// Nil turns the gesture off (a message being edited).
    let onReply: (() -> Void)?

    /// How far a message is pulled before letting go makes it the reply.
    private static let threshold: CGFloat = 56
    /// Past the threshold the message only creeps further, like a rubber band.
    private static let maxOffset: CGFloat = 80

    @State private var offset: CGFloat = 0

    private var progress: CGFloat {
        min(offset / Self.threshold, 1)
    }

    func body(content: Content) -> some View {
        content
            .offset(x: offset)
            .background(alignment: .leading) {
                Image(systemName: "arrowshape.turn.up.left.fill")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .frame(width: 28, height: 28)
                    .background(Color(.secondarySystemBackground), in: Circle())
                    .scaleEffect(0.6 + progress * 0.4)
                    .opacity(progress)
                    .offset(x: offset - 36)
                    .accessibilityHidden(true)
            }
            .sensoryFeedback(.impact(weight: .light), trigger: progress >= 1) { _, armed in armed }
            .sidePan(shouldBegin: isReply, onChange: follow) { release(finished: $0 != nil) }
    }

    /// Only a pull to the right. One from the screen's edge opens the
    /// history drawer instead, and one that starts on a wide table or code
    /// block is its sideways scroll.
    private func isReply(_ start: SidePanStart) -> Bool {
        onReply != nil
            && start.direction == .right
            && start.point.x >= sideDrawerEdge
            && !start.isInSideScroller
    }

    /// Moves the message with a pull of `x` points, rubber-banding past the
    /// threshold.
    private func follow(_ x: CGFloat) {
        let raw = max(0, x)
        let eased = raw > Self.threshold
            ? Self.threshold + (raw - Self.threshold) / 3
            : raw
        offset = min(eased, Self.maxOffset)
    }

    /// Springs back; a finished pull past the threshold is the reply, a
    /// cancelled one (a call, a scroll taking over) isn't.
    private func release(finished: Bool) {
        if finished, offset >= Self.threshold {
            onReply?()
        }
        withAnimation(Motion.moving(.spring(duration: 0.3))) { offset = 0 }
    }
}

extension View {
    /// Pull right to reply; see `SwipeToReply`.
    func swipeToReply(_ onReply: (() -> Void)?) -> some View {
        modifier(SwipeToReply(onReply: onReply))
    }
}
