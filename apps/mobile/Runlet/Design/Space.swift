import CoreGraphics

/// The only spacings and paddings a view may use, the same steps as
/// `--space-*` in the web's `tokens.css`. `docs/spacing.md` says which one
/// goes where; `scripts/check-spacing.ts` rejects bare numbers.
enum Space {
    static let xxs: CGFloat = 2
    static let xs: CGFloat = 4
    static let sm: CGFloat = 8
    static let md: CGFloat = 12
    static let lg: CGFloat = 16
    static let xl: CGFloat = 24
    static let xxl: CGFloat = 32
    static let xxxl: CGFloat = 48

    /// The screen's side inset.
    static let page = lg
    /// Between messages.
    static let turn = xxl
    /// Between the paragraphs, tools and cards inside one reply.
    static let block = md
}
