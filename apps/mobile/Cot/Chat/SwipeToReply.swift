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
    /// Decided on the first few points: a vertical move is a scroll and
    /// leaves the message alone for the rest of that drag.
    @State private var horizontal: Bool?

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
            .simultaneousGesture(onReply == nil ? nil : drag)
    }

    private var drag: some Gesture {
        DragGesture(minimumDistance: 12)
            .onChanged { value in
                let x = value.translation.width
                let y = value.translation.height
                if horizontal == nil {
                    horizontal = x > abs(y) * 1.5
                }
                guard horizontal == true else { return }
                let raw = max(0, x)
                let eased = raw > Self.threshold
                    ? Self.threshold + (raw - Self.threshold) / 3
                    : raw
                offset = min(eased, Self.maxOffset)
            }
            .onEnded { _ in
                if horizontal == true, offset >= Self.threshold {
                    onReply?()
                }
                horizontal = nil
                withAnimation(.spring(duration: 0.3)) { offset = 0 }
            }
    }
}

extension View {
    /// Pull right to reply; see `SwipeToReply`.
    func swipeToReply(_ onReply: (() -> Void)?) -> some View {
        modifier(SwipeToReply(onReply: onReply))
    }
}
