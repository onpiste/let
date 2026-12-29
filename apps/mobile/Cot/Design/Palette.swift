import SwiftUI
import UIKit

/// The colour roles, the same names and values as `--*` in the web's
/// `tokens.css`; `docs/design.md` says which one goes where and
/// `bun run lint` compares the two files. Neutral text and surfaces stay
/// the system's (`.secondary`, `Color(.systemBackground)`).
///
/// `Color.accentColor` (the asset, and every button's tint) is the web's
/// `--accent-strong`: dark enough to read as text and under `onAccent`.
extension Color {
    /// `--accent`, the brand orange, for marks that carry no text: dots,
    /// rings, bars, waves.
    static let brand = role(light: 0xD9774B, dark: 0xE08A5F)
    /// `--accent-text`: text and icons on a fill of `accentColor`.
    static let onAccent = role(light: 0xFFFFFF, dark: 0x1A1917)
    static let ok = role(light: 0x28734A, dark: 0x5CC08A)
    static let warn = role(light: 0x86590F, dark: 0xE5B25E)
    static let danger = role(light: 0xB03A2F, dark: 0xF07A6D)
    /// The user's message bubble: a quiet neutral rather than the accent.
    static let userBubble = role(light: 0xECE7DD, dark: 0x2F2C28)

    private static func role(light: Int, dark: Int) -> Color {
        Color(UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(
                red: CGFloat(hex >> 16 & 0xFF) / 255,
                green: CGFloat(hex >> 8 & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255,
                alpha: 1
            )
        })
    }
}

/// The new-chat colours: accent, rose, violet (tokens.css `--glow-*`).
enum Glow {
    static let colors: [Color] = [
        Color(red: 0.88, green: 0.54, blue: 0.31),
        Color(red: 0.85, green: 0.38, blue: 0.48),
        Color(red: 0.54, green: 0.44, blue: 0.84)
    ]
    static let gradient = LinearGradient(
        colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing
    )
}

extension View {
    /// For the label of a `.borderedProminent` button, which iOS always
    /// draws white: too faint on the dark theme's lighter accent.
    func onAccent() -> some View {
        modifier(OnAccent())
    }
}

private struct OnAccent: ViewModifier {
    @Environment(\.isEnabled) private var isEnabled

    func body(content: Content) -> some View {
        content.foregroundStyle(isEnabled ? Color.onAccent : Color.secondary)
    }
}
