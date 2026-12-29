import SwiftUI
import UIKit

/// Which way a sideways pull goes. Nil for anything mostly vertical, which
/// is a scroll.
enum SidePanDirection {
    case left, right

    init?(dx: CGFloat, dy: CGFloat) {
        guard abs(dx) > abs(dy) * 1.5 else { return nil }
        self = dx > 0 ? .right : .left
    }
}

/// A sideways pull that is about to begin, for its owner to accept or leave
/// to whatever else is under the finger.
@MainActor
struct SidePanStart {
    /// Where the touch went down, in window coordinates.
    let point: CGPoint
    let direction: SidePanDirection
    let window: UIWindow?

    /// Whether it began in a list or any other scroll view.
    var isInScrollView: Bool {
        !scrollViews.isEmpty
    }

    /// Whether it began in something that scrolls sideways itself, such as
    /// a wide table or code block.
    var isInSideScroller: Bool {
        scrollViews.contains { $0.contentSize.width > $0.bounds.width + 1 }
    }

    private var scrollViews: [UIScrollView] {
        var found: [UIScrollView] = []
        var view = window?.hitTest(point, with: nil)
        while let current = view {
            if let scroll = current as? UIScrollView {
                found.append(scroll)
            }
            view = current.superview
        }
        return found
    }
}

/// How a pull that ran to its end finished, in points: positive is right.
struct SidePanEnd {
    let distance: CGFloat
    /// Where the pull would have coasted to; tells a fling from a slow drag.
    let projected: CGFloat
}

extension View {
    /// The one sideways drag in the app: every custom horizontal swipe uses
    /// it, so a touch only ever does one thing. Its direction is settled
    /// once, on the first points; a vertical move or one `shouldBegin`
    /// refuses is left to the scroll view or row for the rest of the touch,
    /// and once the pull begins nothing scrolls underneath it.
    /// `onEnd` gets nil when the system took the touch away.
    /// `overButtons` is for a view full of buttons, which from iOS 26 hold a
    /// touch that a UIKit pan above them wants: a SwiftUI drag runs beside
    /// them instead. The owner disables its buttons while it is pulled, so
    /// none is pressed on release, and leaves its scroll views' touches alone.
    func sidePan(
        overButtons: Bool = false,
        shouldBegin: @escaping @MainActor (SidePanStart) -> Bool,
        onChange: @escaping (CGFloat) -> Void,
        onEnd: @escaping (SidePanEnd?) -> Void
    ) -> some View {
        modifier(SidePan(
            overButtons: overButtons, shouldBegin: shouldBegin, onChange: onChange, onEnd: onEnd
        ))
    }
}

private struct SidePan: ViewModifier {
    let overButtons: Bool
    let shouldBegin: @MainActor (SidePanStart) -> Bool
    let onChange: (CGFloat) -> Void
    let onEnd: (SidePanEnd?) -> Void

    func body(content: Content) -> some View {
        if #available(iOS 18.0, *), !overButtons {
            content.gesture(
                SidePanGesture(shouldBegin: shouldBegin, onChange: onChange, onEnd: onEnd)
            )
        } else {
            content.modifier(
                SidePanDrag(shouldBegin: shouldBegin, onChange: onChange, onEnd: onEnd)
            )
        }
    }
}

/// Its own class, so two of them can tell each other from a scroll's pan.
private final class SidePanRecognizer: UIPanGestureRecognizer {}

/// A UIKit pan, because a SwiftUI `DragGesture` can't refuse a touch: it
/// claims every drag whatever its direction, or, run simultaneously, lets
/// the list scroll and the row swipe along with it.
@available(iOS 18.0, *)
private struct SidePanGesture: UIGestureRecognizerRepresentable {
    let shouldBegin: @MainActor (SidePanStart) -> Bool
    let onChange: (CGFloat) -> Void
    let onEnd: (SidePanEnd?) -> Void

    func makeCoordinator(converter _: CoordinateSpaceConverter) -> Coordinator {
        Coordinator(shouldBegin: shouldBegin)
    }

    func makeUIGestureRecognizer(context: Context) -> SidePanRecognizer {
        let pan = SidePanRecognizer()
        pan.delegate = context.coordinator
        return pan
    }

    func updateUIGestureRecognizer(_: SidePanRecognizer, context: Context) {
        context.coordinator.shouldBegin = shouldBegin
    }

    func handleUIGestureRecognizerAction(_ pan: SidePanRecognizer, context _: Context) {
        // Measured in the window: the pulled view itself moves.
        let x = pan.translation(in: pan.view?.window).x
        switch pan.state {
        case .began, .changed:
            onChange(x)
        case .ended:
            let speed = pan.velocity(in: pan.view?.window).x
            onEnd(SidePanEnd(distance: x, projected: x + speed * 0.25))
        case .cancelled, .failed:
            onEnd(nil)
        default:
            break
        }
    }

    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        var shouldBegin: @MainActor (SidePanStart) -> Bool

        init(shouldBegin: @escaping @MainActor (SidePanStart) -> Bool) {
            self.shouldBegin = shouldBegin
        }

        /// Asked once per touch; a refusal fails the pan until the next one.
        func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
            guard let pan = recognizer as? SidePanRecognizer,
                  let window = pan.view?.window else { return false }
            let velocity = pan.velocity(in: window)
            guard let direction = SidePanDirection(dx: velocity.x, dy: velocity.y) else {
                return false
            }
            let now = pan.location(in: window)
            let moved = pan.translation(in: window)
            let start = CGPoint(x: now.x - moved.x, y: now.y - moved.y)
            return shouldBegin(SidePanStart(point: start, direction: direction, window: window))
        }

        /// Never together with another pan (a scroll, a row's swipe
        /// actions); long-press menus and the like keep working.
        func gestureRecognizer(
            _: UIGestureRecognizer,
            shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer
        ) -> Bool {
            !(other is UIPanGestureRecognizer)
        }

        /// A scroll waits until this pan has refused the touch, which it
        /// does on the first points of a vertical move. Otherwise a pull
        /// that drifts a little would start the scroll first.
        func gestureRecognizer(
            _: UIGestureRecognizer,
            shouldBeRequiredToFailBy other: UIGestureRecognizer
        ) -> Bool {
            guard let scroll = other.view as? UIScrollView else { return false }
            return scroll.panGestureRecognizer === other
        }
    }
}

/// For iOS 17, which can't put a UIKit recognizer on a SwiftUI view, and for
/// pulls over buttons (`overButtons`): a drag that
/// settles its direction and owner on the first points. It can't hold the
/// scroll view still, but never acts on a touch it refused.
private struct SidePanDrag: ViewModifier {
    let shouldBegin: @MainActor (SidePanStart) -> Bool
    let onChange: (CGFloat) -> Void
    let onEnd: (SidePanEnd?) -> Void

    /// Whether this touch is ours; nil until it is settled.
    @State private var accepted: Bool?
    /// Resets even when the system cancels the drag, which skips `onEnded`.
    @GestureState private var touching = false

    func body(content: Content) -> some View {
        content
            .simultaneousGesture(drag)
            .onChange(of: touching) {
                guard !touching else { return }
                if accepted == true {
                    onEnd(nil)
                }
                accepted = nil
            }
    }

    private var drag: some Gesture {
        DragGesture(minimumDistance: 12, coordinateSpace: .global)
            .updating($touching) { _, state, _ in state = true }
            .onChanged { value in
                let mine = accepted ?? accepts(value)
                accepted = mine
                if mine {
                    onChange(value.translation.width)
                }
            }
            .onEnded { value in
                if accepted == true {
                    onEnd(SidePanEnd(
                        distance: value.translation.width,
                        projected: value.predictedEndTranslation.width
                    ))
                }
                accepted = nil
            }
    }

    @MainActor
    private func accepts(_ value: DragGesture.Value) -> Bool {
        let moved = value.translation
        guard let direction = SidePanDirection(dx: moved.width, dy: moved.height) else {
            return false
        }
        let window = UIApplication.shared.connectedScenes
            .compactMap { ($0 as? UIWindowScene)?.keyWindow }
            .first
        return shouldBegin(
            SidePanStart(point: value.startLocation, direction: direction, window: window)
        )
    }
}
