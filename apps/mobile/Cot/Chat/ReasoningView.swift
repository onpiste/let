import SwiftUI

/// The model's reasoning, collapsed behind a "Thinking" disclosure.
struct ReasoningView: View {
    let text: String
    let streaming: Bool

    var body: some View {
        DisclosureGroup {
            Text(text)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.top, Space.sm)
        } label: {
            // Text only, matching the web `thinking.tsx` summary.
            Text(streaming ? "Thinking…" : "Thought")
                .font(.footnote)
                .foregroundStyle(.secondary)
                // Lines up with the tool chips' labels, past their 8pt dot.
                .padding(.leading, Space.lg)
        }
        // Grey label and chevron, not the accent (web: `thinking.tsx`).
        .tint(Color.secondary)
    }
}
