import SwiftUI

/// The text buttons, the same shapes as the web's in `base.css`:
/// `.pill(.primary)` is `.primary-btn`, `.pill(.secondary)` is
/// `.secondary-btn` and `.small` is `.small-btn`. `bun run lint` rejects the
/// system's bordered styles, whose shape changes with each iOS.
struct PillButtonStyle: ButtonStyle {
    enum Kind {
        /// The one thing to do here; at most one in a group.
        case primary
        /// Anything beside it.
        case secondary
    }

    enum Size {
        /// In a card in the chat, or a row.
        case small
        case regular
        /// The only button on its screen (`.signin-btn`).
        case large
    }

    let kind: Kind
    let size: Size

    func makeBody(configuration: Configuration) -> some View {
        Pill(configuration: configuration, kind: kind, size: size)
    }

    /// A view of its own, so it can read the environment.
    private struct Pill: View {
        let configuration: Configuration
        let kind: Kind
        let size: Size
        @Environment(\.isEnabled) private var isEnabled
        @Environment(\.accessibilityReduceMotion) private var reduceMotion

        var body: some View {
            configuration.label
                .font(font.weight(.medium))
                .foregroundStyle(kind == .primary ? Color.onAccent : Color.primary)
                .padding(.horizontal, horizontal)
                .padding(.vertical, vertical)
                .background(
                    kind == .primary ? Color.accentColor : Color(.systemBackground),
                    in: Capsule()
                )
                .overlay {
                    if kind == .secondary {
                        Capsule().strokeBorder(Color(.systemGray4), lineWidth: 1)
                    }
                }
                .opacity(isEnabled ? 1 : 0.6)
                .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
                .animation(.quick, value: configuration.isPressed)
                .touchTarget(from: height, .vertical)
        }

        private var font: Font {
            switch size {
            case .small: .footnote
            case .regular: .subheadline
            case .large: .body
            }
        }

        private var horizontal: CGFloat {
            switch size {
            case .small: Space.md
            case .regular: Space.lg
            case .large: Space.xl
            }
        }

        private var vertical: CGFloat {
            switch size {
            case .small: Space.xs
            case .regular: Space.sm
            case .large: Space.md
            }
        }

        /// As drawn at the default text size: a line and its padding.
        private var height: CGFloat {
            switch size {
            case .small: 26
            case .regular: 36
            case .large: 46
            }
        }
    }
}

/// A way out beside a pill (Cancel, Archive): plain, muted text, the web's
/// `.link-btn`.
struct QuietButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        Quiet(configuration: configuration)
    }

    private struct Quiet: View {
        let configuration: Configuration
        @Environment(\.isEnabled) private var isEnabled

        var body: some View {
            configuration.label
                .foregroundStyle(Color.muted)
                .opacity(isEnabled && !configuration.isPressed ? 1 : 0.6)
                .touchTarget(from: 20, .vertical)
        }
    }
}

extension ButtonStyle where Self == PillButtonStyle {
    static func pill(
        _ kind: PillButtonStyle.Kind, _ size: PillButtonStyle.Size = .regular
    ) -> PillButtonStyle {
        PillButtonStyle(kind: kind, size: size)
    }
}

extension ButtonStyle where Self == QuietButtonStyle {
    static var quiet: QuietButtonStyle {
        QuietButtonStyle()
    }
}
