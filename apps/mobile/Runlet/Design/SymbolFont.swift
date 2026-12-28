import SwiftUI

/// Sizes for SF Symbols drawn on their own in a button of fixed size. A
/// symbol beside text takes that text's font instead, so they scale together.
/// Icons are always SF Symbols, never emoji (docs/spacing.md, "Icons").
extension Font {
    /// In a 32 or 36pt round button.
    static let symbol = Font.system(size: 16, weight: .medium)
    /// In the small remove badge on an attachment.
    static let symbolBadge = Font.system(size: 9, weight: .bold)
    /// A `.circle.fill` symbol that is itself the 32pt button.
    static let symbolButton = Font.system(size: 32)
}
