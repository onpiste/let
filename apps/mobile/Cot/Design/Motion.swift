import SwiftUI
import UIKit

/// The timings, by what they are for; `.snappy` is the drawer's and other
/// larger moves'. The web's are `--time-*` in `tokens.css`.
extension Animation {
    /// Answers a tap: a press, a row opening (`--time-fast`).
    static let quick = Animation.easeOut(duration: 0.15)
    /// Springs back into place when let go (`--time-slow`).
    static let settle = Animation.spring(duration: 0.3)
    /// One shape becoming another: the magnifier and the search field.
    static let morph = Animation.spring(response: 0.4, dampingFraction: 0.82)
}

/// Motion that respects Reduce Motion: with it on, things fade or change at
/// once instead of sliding, scaling or springing, like the web's
/// `prefers-reduced-motion` rules. `bun run lint` rejects a bare `.snappy`,
/// `.spring`, `.move` or `.scale`. A view that needs more than this reads
/// `accessibilityReduceMotion` itself.
@MainActor
enum Motion {
    /// The curve for something that moves; nil, so no animation, when reduced.
    static func moving(_ animation: Animation) -> Animation? {
        UIAccessibility.isReduceMotionEnabled ? nil : animation
    }

    /// Fades in and out, with `movement` as well unless motion is reduced.
    static func enter(_ movement: AnyTransition) -> AnyTransition {
        UIAccessibility.isReduceMotionEnabled
            ? .opacity
            : movement.combined(with: .opacity)
    }
}
