import SwiftUI
import UIKit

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
            .modifier(ReplyGesture(enabled: onReply != nil, onChange: follow, onEnd: release))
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

/// The pull itself. From iOS 18 it is a UIKit pan that only begins for a
/// rightward, mostly horizontal move, so a vertical drag never reaches it
/// and the chat scrolls from any point on a message. A SwiftUI
/// `DragGesture` claimed every drag past a few points, whatever its
/// direction, and held the scroll view up: the list often wouldn't move
/// when a drag started on a message, mostly the user's own on the right.
private struct ReplyGesture: ViewModifier {
    let enabled: Bool
    let onChange: (CGFloat) -> Void
    let onEnd: (Bool) -> Void

    func body(content: Content) -> some View {
        if !enabled {
            content
        } else if #available(iOS 18.0, *) {
            content.gesture(ReplyPan(onChange: onChange, onEnd: onEnd))
        } else {
            content.modifier(ReplyDrag(onChange: onChange, onEnd: onEnd))
        }
    }
}

@available(iOS 18.0, *)
private struct ReplyPan: UIGestureRecognizerRepresentable {
    let onChange: (CGFloat) -> Void
    let onEnd: (Bool) -> Void

    func makeCoordinator(converter _: CoordinateSpaceConverter) -> Coordinator {
        Coordinator()
    }

    func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
        let pan = UIPanGestureRecognizer()
        pan.delegate = context.coordinator
        return pan
    }

    func handleUIGestureRecognizerAction(_ pan: UIPanGestureRecognizer, context _: Context) {
        switch pan.state {
        case .began, .changed:
            onChange(pan.translation(in: pan.view).x)
        case .ended:
            onEnd(true)
        case .cancelled, .failed:
            onEnd(false)
        default:
            break
        }
    }

    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        /// Only a pull to the right: anything else fails at once and is
        /// left to the scroll view. A pull from the screen's edge opens the
        /// history drawer instead, and one that starts on a wide table or
        /// code block is its sideways scroll; neither is a reply.
        func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
            guard let pan = recognizer as? UIPanGestureRecognizer,
                  let window = pan.view?.window else { return false }
            let velocity = pan.velocity(in: pan.view)
            let start = startPoint(pan, in: window)
            return velocity.x > abs(velocity.y) * 1.5
                && start.x >= sideDrawerEdge
                && !startsInSideScroller(pan, at: start, in: window)
        }

        /// Where the touch went down, in window coordinates.
        private func startPoint(_ pan: UIPanGestureRecognizer, in window: UIWindow) -> CGPoint {
            let now = pan.location(in: window)
            let moved = pan.translation(in: window)
            return CGPoint(x: now.x - moved.x, y: now.y - moved.y)
        }

        /// Whether the touch began in a scroll view wider than its frame,
        /// between the touched view and the message.
        private func startsInSideScroller(
            _ pan: UIPanGestureRecognizer, at start: CGPoint, in window: UIWindow
        ) -> Bool {
            var view = window.hitTest(start, with: nil)
            while let current = view, current !== pan.view {
                if let scroll = current as? UIScrollView,
                   scroll.contentSize.width > scroll.bounds.width + 1 {
                    return true
                }
                view = current.superview
            }
            return false
        }

        /// The long-press menu and the drawer keep working alongside it.
        func gestureRecognizer(
            _: UIGestureRecognizer,
            shouldRecognizeSimultaneouslyWith _: UIGestureRecognizer
        ) -> Bool {
            true
        }
    }
}

/// iOS 17: a SwiftUI drag that settles its direction on the first points.
/// A drag from the screen's edge is the history drawer's, never a reply.
private struct ReplyDrag: ViewModifier {
    let onChange: (CGFloat) -> Void
    let onEnd: (Bool) -> Void

    /// Decided on the first few points: a vertical move is a scroll and
    /// leaves the message alone for the rest of that drag.
    @State private var horizontal: Bool?

    func body(content: Content) -> some View {
        content.simultaneousGesture(drag)
    }

    private var drag: some Gesture {
        DragGesture(minimumDistance: 12, coordinateSpace: .global)
            .onChanged { value in
                let x = value.translation.width
                let y = value.translation.height
                if horizontal == nil {
                    horizontal = x > abs(y) * 1.5
                        && value.startLocation.x >= sideDrawerEdge
                }
                if horizontal == true {
                    onChange(x)
                }
            }
            .onEnded { _ in
                if horizontal == true {
                    onEnd(true)
                }
                horizontal = nil
            }
    }
}

extension View {
    /// Pull right to reply; see `SwipeToReply`.
    func swipeToReply(_ onReply: (() -> Void)?) -> some View {
        modifier(SwipeToReply(onReply: onReply))
    }
}
