import SwiftUI
import UIKit

extension Color {
    /// The user's message bubble: a quiet neutral rather than the accent,
    /// the same colours as `--user-bubble` in the web's `tokens.css`.
    static let userBubble = Color(UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 0x2F / 255, green: 0x2C / 255, blue: 0x28 / 255, alpha: 1)
            : UIColor(red: 0xEC / 255, green: 0xE7 / 255, blue: 0xDD / 255, alpha: 1)
    })
}
