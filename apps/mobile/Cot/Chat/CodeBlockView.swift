import SwiftUI
import UIKit

/// A fenced code block: its language and a copy button over the code,
/// which scrolls sideways. Mirrors the code blocks Streamdown draws on the
/// web (message.tsx, `@streamdown/code`).
struct CodeBlockView: View {
    let language: String?
    let text: String

    @State private var copied = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: Space.sm) {
                Text(language?.isEmpty == false ? language ?? "" : "code")
                    .font(.caption.monospaced())
                    .foregroundStyle(Color.muted)
                Spacer()
                Button(action: copy) {
                    Label(copied ? "Copied" : "Copy", systemImage: copied ? "checkmark" : "doc.on.doc")
                        .labelStyle(.iconOnly)
                        .font(.footnote)
                        .frame(width: 32, height: 28)
                        .touchTarget(from: 28)
                }
                .buttonStyle(.plain)
                .foregroundStyle(Color.muted)
                .accessibilityLabel(copied ? "Copied" : "Copy code")
            }
            .padding(.leading, Space.md)
            .padding(.trailing, Space.xs)
            .padding(.top, Space.xs)
            ScrollView(.horizontal, showsIndicators: false) {
                Text(text)
                    .font(.system(.footnote, design: .monospaced))
                    .padding([.horizontal, .bottom], Space.md)
                    .padding(.top, Space.xxs)
            }
        }
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: Radius.md))
        .sensoryFeedback(.success, trigger: copied) { _, now in now }
    }

    private func copy() {
        UIPasteboard.general.string = text
        copied = true
        Task {
            try? await Task.sleep(for: .seconds(1.5))
            copied = false
        }
    }
}
