import SwiftUI

/// How far from the leading edge a swipe has to start to open the drawer.
/// Swipe-to-reply ignores pulls that start here, so one swipe never both
/// opens history and quotes a message.
let sideDrawerEdge: CGFloat = 24

extension View {
    /// Slides `drawer` in from the leading edge, over this view.
    func sideDrawer(
        isOpen: Binding<Bool>, @ViewBuilder drawer: () -> some View
    ) -> some View {
        modifier(SideDrawer(isOpen: isOpen, drawer: drawer()))
    }
}

/// A drawer from the leading edge, like the web's history drawer
/// (`history.css`): open it with a button or a swipe from the edge, close it
/// by swiping the dimmed chat, the drawer's header or its footer back, or by
/// tapping the dimmed chat. A swipe on the list is for its rows.
private struct SideDrawer<Drawer: View>: ViewModifier {
    @Binding var isOpen: Bool
    let drawer: Drawer

    @State private var screenWidth: CGFloat = 390
    @State private var drag: CGFloat = 0

    private var width: CGFloat {
        min(screenWidth * 0.85, 340)
    }

    /// 0 closed … 1 open, following the finger while it drags.
    private var reveal: CGFloat {
        min(1, max(0, (isOpen ? 1 : 0) + drag / width))
    }

    func body(content: Content) -> some View {
        ZStack(alignment: .leading) {
            content
                .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { screenWidth = $0 }
            Color.black
                .opacity(0.3 * reveal)
                .ignoresSafeArea()
                .allowsHitTesting(isOpen)
                .onTapGesture { isOpen = false }
                .accessibilityHidden(true)
            drawer
                .frame(width: width)
                .frame(maxHeight: .infinity)
                .background(Color(.systemBackground).ignoresSafeArea())
                .offset(x: (reveal - 1) * width)
                .allowsHitTesting(isOpen)
                // A pull that starts on a button isn't a press of it.
                .disabled(drag != 0)
                .sidePan(
                    overButtons: true, shouldBegin: isDrawerSwipe,
                    onChange: { drag = $0 }, onEnd: settle
                )
                .accessibilityHidden(!isOpen)
        }
        .sidePan(shouldBegin: isChatSwipe, onChange: { drag = $0 }, onEnd: settle)
        .animation(Motion.moving(.snappy), value: isOpen)
        // The composer's or search field's keyboard shouldn't outlive the switch.
        .onChange(of: isOpen) {
            UIApplication.shared.sendAction(
                #selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil
            )
        }
    }

    /// Opens from the screen's edge, and closes from the dimmed chat; a
    /// touch on the drawer is for `isDrawerSwipe`.
    private func isChatSwipe(_ start: SidePanStart) -> Bool {
        isOpen
            ? start.direction == .left && start.point.x > width
            : start.direction == .right && start.point.x < sideDrawerEdge
    }

    /// Closes from the header and footer. On the list a swipe belongs to the
    /// row under it (Archive, Delete, Pin).
    private func isDrawerSwipe(_ start: SidePanStart) -> Bool {
        isOpen && start.direction == .left && start.point.x <= width && !start.isInScrollView
    }

    private func settle(_ end: SidePanEnd?) {
        withAnimation(Motion.moving(.snappy)) {
            if let end {
                isOpen = DrawerSwipe.isOpen(after: end, wasOpen: isOpen, width: width)
            }
            drag = 0
        }
    }
}

enum DrawerSwipe {
    /// Whether the drawer ends up open: pulled a third of its width, or
    /// flung towards half of it, it changes sides.
    static func isOpen(after end: SidePanEnd, wasOpen: Bool, width: CGFloat) -> Bool {
        // Towards the other side is positive, whichever side it is on.
        let sign: CGFloat = wasOpen ? -1 : 1
        let switched = end.distance * sign > width / 3 || end.projected * sign > width / 2
        return switched != wasOpen
    }
}
