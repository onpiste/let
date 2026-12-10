import SwiftUI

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

/// The warm light rising from behind the composer on a new chat
/// (home.css `.home-glow`): fades and grows in, then breathes slowly.
struct HomeGlow: View {
    @State private var shown = false
    @State private var breathe = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        // Fills the screen it's given and lights its lower 60%.
        GeometryReader { geo in
            let size = CGSize(width: geo.size.width, height: geo.size.height * 0.6)
            // Dark needs more of it to read as light (tokens.css `--glow-alpha`).
            let k = scheme == .dark ? 1.7 : 1
            ZStack {
                blob(Glow.colors[0], 0.34 * k, x: 0.25, scale: 1.2, in: size)
                blob(Glow.colors[1], 0.26 * k, x: 0.55, scale: 1.1, in: size)
                blob(Glow.colors[2], 0.30 * k, x: 0.85, scale: 1.2, in: size)
            }
            .frame(width: size.width, height: size.height)
            .blur(radius: 30)
            .scaleEffect(
                x: breathe ? 1.06 : 1,
                y: breathe ? 1.12 : (shown || reduceMotion ? 1 : 0.6),
                anchor: .bottom
            )
            .frame(maxHeight: .infinity, alignment: .bottom)
        }
        .opacity(shown ? 1 : 0)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .onAppear {
            withAnimation(.timingCurve(0.23, 1, 0.32, 1, duration: 1.2)) { shown = true }
            guard !reduceMotion else { return }
            withAnimation(.easeInOut(duration: 9).delay(1.2).repeatForever()) {
                breathe = true
            }
        }
    }

    /// One soft light centred on the bottom edge, `x` of the way across.
    private func blob(
        _ color: Color, _ alpha: Double, x: Double, scale: Double, in size: CGSize
    ) -> some View {
        let w = size.width * scale * 0.6
        let h = size.height * scale
        return Ellipse()
            .fill(RadialGradient(
                colors: [color.opacity(alpha), .clear],
                center: .center, startRadius: 0, endRadius: max(w, h) * 0.7
            ))
            .frame(width: w * 2, height: h * 2)
            .position(x: x * size.width, y: size.height)
    }
}
