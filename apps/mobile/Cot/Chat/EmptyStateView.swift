import SwiftUI

/// The starter prompts with their icons (empty-state.tsx `SUGGESTIONS`).
private let suggestions: [(text: String, icon: String)] = [
    ("帮我规划一下今天要做的事", "calendar"),
    ("Remind me in 10 minutes to stretch", "clock"),
    ("我叫什么名字？你还记得我什么？", "person"),
    ("Help me write a polite follow-up email", "envelope")
]

/// Time-of-day greeting for the empty chat and sign-in screens.
func greeting(at date: Date = Date()) -> String {
    switch Calendar.current.component(.hour, from: date) {
    case ..<5: "Still up?"
    case ..<12: "Good morning"
    case ..<18: "Good afternoon"
    default: "Good evening"
    }
}

/// The greeting with the user's name: "Good evening, Ann", and a question
/// keeps its mark at the end, "Still up, Ann?" (greeting.ts too).
func greeting(for name: String, at date: Date = Date()) -> String {
    let text = greeting(at: date)
    guard text.hasSuffix("?") else { return "\(text), \(name)" }
    return "\(text.dropLast()), \(name)?"
}

/// The new-chat screen (empty-state.tsx): the assistant's mark and a
/// greeting centred, starter prompts above the composer, led by the last
/// conversation to pick it up again. ChatView draws `HomeGlow` behind
/// it. Each new chat shows it afresh, so the entrance plays each time.
struct EmptyStateView: View {
    let user: User
    /// The assistant's name and avatar from settings ("" shows the spark).
    let name: String
    let avatar: String
    /// The conversation to offer to continue, if any.
    let recent: ChatSummary?
    /// A chat of its own for one subject, not the main chat.
    let topic: Bool
    let onSuggestion: (String) -> Void
    let onContinue: (String) -> Void

    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Spacer(minLength: Space.xl)
            VStack(spacing: Space.sm) {
                mark
                    .scaleEffect(shown || reduceMotion ? 1 : 0.3)
                    .rotationEffect(.degrees(shown || reduceMotion ? 0 : -120))
                    .opacity(shown ? 1 : 0)
                    .animation(entrance(0.9, delay: 0.15), value: shown)
                    .padding(.bottom, Space.lg)
                Text(greeting(for: user.firstName))
                    .font(.system(.largeTitle, design: .serif, weight: .medium))
                    .modifier(FocusIn(shown: shown, still: reduceMotion))
                    .animation(entrance(0.7, delay: 0.3), value: shown)
                Text(
                    topic ? "A separate chat for one thing. What are we working on?"
                        : "I'm \(name), your personal assistant. What's on your mind?"
                )
                    .foregroundStyle(Color.muted)
                    .modifier(FocusIn(shown: shown, still: reduceMotion))
                    .animation(entrance(0.7, delay: 0.38), value: shown)
            }
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)
            Spacer(minLength: Space.xxl)
            VStack(alignment: .leading, spacing: Space.xxs) {
                ForEach(Array(rows.enumerated()), id: \.offset) { i, item in
                    Button(action: item.action) {
                        HStack(spacing: Space.md) {
                            Image(systemName: item.icon)
                                .foregroundStyle(Color.muted)
                                .frame(width: 22)
                            Text(item.text)
                                .lineLimit(item.oneLine ? 1 : nil)
                                .multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                        }
                        .padding(.vertical, Space.md)
                        .padding(.horizontal, Space.md)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .opacity(shown ? 1 : 0)
                    .offset(y: shown || reduceMotion ? 0 : 6)
                    .animation(entrance(0.5, delay: 0.42 + Double(i) * 0.06), value: shown)
                }
            }
            .padding(.bottom, Space.sm)
        }
        // Fill the visible scroller so the prompts sit at its foot; less the
        // list's vertical padding, so an empty chat doesn't scroll.
        .containerRelativeFrame(.vertical) { height, _ in height - 2 * Space.md }
        .onAppear { shown = true }
    }

    /// The user's avatar in a soft disc, else the spark (home.css `.home-avatar`).
    @ViewBuilder private var mark: some View {
        if avatar.isEmpty {
            CotMark()
                .fill(Glow.gradient)
                .frame(width: 44, height: 44)
        } else {
            Text(avatar)
                .font(.system(size: 28)) // design-ok: an emoji drawn as a picture
                .frame(width: 56, height: 56)
                .background(.regularMaterial, in: Circle())
                .shadow(color: .black.opacity(0.08), radius: 8, y: 2)
                .accessibilityHidden(true)
        }
    }

    private struct Row {
        let text: String
        let icon: String
        /// The continue row keeps to one line; prompts wrap.
        let oneLine: Bool
        let action: () -> Void
    }

    /// The continue row, then the starter prompts.
    private var rows: [Row] {
        var rows = suggestions.map { item in
            Row(text: item.text, icon: item.icon, oneLine: false) { onSuggestion(item.text) }
        }
        if let recent {
            let row = Row(text: "Continue “\(recent.title)”", icon: "arrowshape.turn.up.left", oneLine: true) {
                onContinue(recent.id)
            }
            rows.insert(row, at: 0)
        }
        return rows
    }

    private func entrance(_ duration: Double, delay: Double) -> Animation {
        reduceMotion
            ? .easeOut(duration: 0.4)
            // home.css `--ease-out`: cubic-bezier(0.23, 1, 0.32, 1).
            : .timingCurve(0.23, 1, 0.32, 1, duration: duration).delay(delay)
    }
}

/// Fades in from blurred and slightly low (home.css `focus-in`).
private struct FocusIn: ViewModifier {
    let shown: Bool
    let still: Bool

    func body(content: Content) -> some View {
        content
            .opacity(shown ? 1 : 0)
            .blur(radius: shown || still ? 0 : 8)
            .offset(y: shown || still ? 0 : 8)
    }
}

/// Cot's four-point spark (cot-mark.tsx draws the same path on a 24 grid).
struct CotMark: Shape {
    func path(in rect: CGRect) -> Path {
        let s = min(rect.width, rect.height) / 24
        func p(_ x: Double, _ y: Double) -> CGPoint {
            CGPoint(x: rect.minX + x * s, y: rect.minY + y * s)
        }
        var path = Path()
        path.move(to: p(12, 1))
        path.addQuadCurve(to: p(23, 12), control: p(13, 11))
        path.addQuadCurve(to: p(12, 23), control: p(13, 13))
        path.addQuadCurve(to: p(1, 12), control: p(11, 13))
        path.addQuadCurve(to: p(12, 1), control: p(11, 11))
        path.closeSubpath()
        return path
    }
}
