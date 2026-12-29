import SwiftUI

extension View {
    /// Grows what a finger can hit to 44pt around a button's label that is
    /// drawn `size` points large, without moving anything. Goes last on the
    /// label. The web does the same with `::after` in interaction.css.
    func touchTarget(from size: CGFloat, _ edges: Edge.Set = .all) -> some View {
        let reach = max(0, (44 - size) / 2)
        return padding(edges, reach)
            .contentShape(Rectangle())
            .padding(edges, -reach)
    }
}
