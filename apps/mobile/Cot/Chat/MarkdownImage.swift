import SwiftUI

/// An image from a reply's Markdown, fitted to the column with rounded
/// corners; the alt text stands in when it can't load. Mirrors Streamdown's
/// image in `packages/chat/src/chat/message.tsx`.
struct MarkdownImage: View {
    let alt: String
    let url: String

    /// Relative paths (e.g. `/files/…`) are the Worker's, as on the web.
    private var resolved: URL? {
        URL(string: url, relativeTo: Config.serverURL)?.absoluteURL
    }

    var body: some View {
        AsyncImage(url: resolved) { phase in
            switch phase {
            case let .success(picture):
                picture
                    .resizable()
                    .scaledToFit()
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                    .accessibilityLabel(alt)
            case .failure:
                Label(alt.isEmpty ? "Image not available" : alt, systemImage: "photo")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            default:
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(Color(.secondarySystemBackground))
                    .frame(height: 160)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
