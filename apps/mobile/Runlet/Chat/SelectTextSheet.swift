import SwiftUI
import UIKit

/// A message's text in a sheet where any part of it can be selected and
/// copied, opened from the long-press menu's "Select Text". SwiftUI's
/// `.textSelection` on iOS only copies a whole `Text`, and making the
/// bubbles themselves selectable fights the scroll, swipe-to-reply and the
/// long-press menu. The web selects in place with the browser's own
/// selection, so it has no counterpart.
struct SelectTextSheet: View {
    let text: String
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            SelectableText(text: text)
                .ignoresSafeArea(edges: .bottom)
                .navigationTitle("Select Text")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { dismiss() }
                    }
                }
        }
    }
}

/// A read-only `UITextView`: unlike `Text`, it selects a range with the
/// system handles and offers Copy, Look Up and Share for just that part.
private struct SelectableText: UIViewRepresentable {
    let text: String

    func makeUIView(context _: Context) -> UITextView {
        let view = UITextView()
        view.isEditable = false
        view.isSelectable = true
        view.font = .preferredFont(forTextStyle: .body)
        view.adjustsFontForContentSizeCategory = true
        view.textColor = .label
        view.backgroundColor = .systemBackground
        view.textContainerInset = UIEdgeInsets(
            top: Space.lg, left: Space.page, bottom: Space.xxl, right: Space.page
        )
        view.dataDetectorTypes = [.link]
        return view
    }

    func updateUIView(_ view: UITextView, context _: Context) {
        if view.text != text {
            view.text = text
        }
    }
}

extension String {
    /// Markdown with its inline marks (`**`, `` ` ``, links) taken out, for
    /// selecting a reply as it reads rather than as it was written.
    var markdownPlainText: String {
        let options = AttributedString.MarkdownParsingOptions(
            interpretedSyntax: .inlineOnlyPreservingWhitespace
        )
        guard let parsed = try? AttributedString(markdown: self, options: options) else {
            return self
        }
        return String(parsed.characters)
    }
}
