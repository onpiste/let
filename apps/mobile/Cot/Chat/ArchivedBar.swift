import SwiftUI

/// Shown in the composer's place while the open chat is archived, as in
/// ChatGPT: it reads like any chat, and Unarchive makes it writable again.
/// Mirrors `archived-bar.tsx`.
struct ArchivedBar: View {
    let onUnarchive: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Text("This conversation is archived. To continue, unarchive it.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button("Unarchive", action: onUnarchive)
                .font(.subheadline.weight(.semibold))
                .buttonStyle(.borderedProminent)
                .buttonBorderShape(.capsule)
        }
        .padding(.leading, 16)
        .padding(.trailing, 10)
        .padding(.vertical, 10)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 20))
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 12)
    }
}
