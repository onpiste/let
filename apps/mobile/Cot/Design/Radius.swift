import SwiftUI

/// The only corner radii a view may use, the same steps as `--corner-*` in
/// the web's `tokens.css`. `docs/design.md` says which one goes where and
/// `bun run lint` compares the two files. A pill is a `Capsule`.
enum Radius {
    static let xs: CGFloat = 4
    static let sm: CGFloat = 8
    static let md: CGFloat = 12
    static let lg: CGFloat = 16
    static let xl: CGFloat = 20
    /// The composer and what replaces it: half its one-line height.
    static let field: CGFloat = 28
}
