import SwiftUI
import UIKit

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
