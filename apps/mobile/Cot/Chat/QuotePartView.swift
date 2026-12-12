import SwiftUI
import UIKit

/// "Quote part": the reply's text, selectable, and a button that quotes
/// just the selected words in the composer. The iOS counterpart of
/// `selection-quote.tsx`, which floats Quote over a selection; SwiftUI text
/// can't add to the system's selection menu, so the selection happens here.
struct QuotePartView: View {
    let text: String
    let onQuote: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var selected = ""

    var body: some View {
        NavigationStack {
            SelectableText(text: text, selected: $selected)
                .padding(.horizontal, 12)
                .navigationTitle("Select to quote")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { dismiss() }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Quote") {
                            onQuote(selected)
                            dismiss()
                        }
                        .disabled(selected.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                }
        }
    }
}

/// Read-only text whose selection is reported back as it changes.
private struct SelectableText: UIViewRepresentable {
    let text: String
    @Binding var selected: String

    func makeUIView(context: Context) -> UITextView {
        let view = UITextView()
        view.isEditable = false
        view.isSelectable = true
        view.font = .preferredFont(forTextStyle: .body)
        view.adjustsFontForContentSizeCategory = true
        view.backgroundColor = .clear
        view.text = text
        view.delegate = context.coordinator
        return view
    }

    func updateUIView(_ view: UITextView, context _: Context) {
        if view.text != text {
            view.text = text
        }
    }

    func makeCoordinator() -> Coordinator {
        Coordinator(selected: $selected)
    }

    final class Coordinator: NSObject, UITextViewDelegate {
        private let selected: Binding<String>

        init(selected: Binding<String>) {
            self.selected = selected
        }

        func textViewDidChangeSelection(_ view: UITextView) {
            guard let range = view.selectedTextRange else { return }
            selected.wrappedValue = view.text(in: range) ?? ""
        }
    }
}
