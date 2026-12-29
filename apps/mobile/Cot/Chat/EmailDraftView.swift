import SwiftUI

/// The email a `sendEmail` call would send, shown whole on its chip so the
/// owner reads exactly what goes out before approving. Mirrors
/// email-draft.tsx.
struct EmailDraftView: View {
    let input: JSONValue

    private func text(_ key: String) -> String {
        input[key]?.string ?? ""
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.xs) {
            (Text("To ").foregroundStyle(Color.muted) + Text(verbatim: text("to")))
            (Text("Subject ").foregroundStyle(Color.muted) + Text(verbatim: text("subject")))
            // Model output, shown as plain text.
            Text(verbatim: text("body"))
                .padding(.top, Space.sm)
                .textSelection(.enabled)
        }
        .font(.subheadline)
        .padding(Space.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: Radius.md).strokeBorder(Color(.systemGray4), lineWidth: 1))
    }
}
