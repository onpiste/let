import SwiftUI

/// The drawer's own pull, for the parts of it that close it.
struct DrawerPull {
    let isPulled: Bool
    let onChange: (CGFloat) -> Void
    let onEnd: (SidePanEnd?) -> Void
}

private struct DrawerPullKey: EnvironmentKey {
    static var defaultValue: DrawerPull? {
        nil
    }
}

extension EnvironmentValues {
    /// Set by `sideDrawer` around its drawer.
    var drawerPull: DrawerPull? {
        get { self[DrawerPullKey.self] }
        set { self[DrawerPullKey.self] = newValue }
    }
}

extension View {
    /// Closes the drawer around it when swiped back: for its header and
    /// footer. The list has none, so a swipe there is for the row under it
    /// (Archive, Delete, Pin).
    func drawerHandle() -> some View {
        modifier(DrawerHandle())
    }
}

private struct DrawerHandle: ViewModifier {
    @Environment(\.drawerPull) private var pull

    func body(content: Content) -> some View {
        content
            // A pull that starts on a button isn't a press of it.
            .disabled(pull?.isPulled == true)
            .contentShape(Rectangle())
            .sidePan(
                overButtons: true,
                shouldBegin: { pull != nil && $0.direction == .left },
                onChange: { pull?.onChange($0) },
                onEnd: { pull?.onEnd($0) }
            )
    }
}
