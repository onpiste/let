import SwiftUI

/// An image from a reply's Markdown, fitted to the column with rounded
/// corners; tap to open it full screen. The alt text stands in when it can't
/// load. Mirrors `packages/chat/src/chat/markdown-image.tsx`.
struct MarkdownImage: View {
    let alt: String
    let url: String
    @State private var image: UIImage?
    @State private var failed = false
    @State private var viewing = false

    /// Relative paths (e.g. `/files/…`) are the Worker's, as on the web.
    private var resolved: URL? {
        URL(string: url, relativeTo: Config.serverURL)?.absoluteURL
    }

    var body: some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .task(id: url) { await load() }
            .fullScreenCover(isPresented: $viewing) {
                if let image {
                    ImageViewer(image: image, name: alt)
                }
            }
    }

    @ViewBuilder
    private var content: some View {
        if let image {
            Button { viewing = true } label: {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
                    .frame(maxWidth: image.size.width)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.sm, style: .continuous))
            }
            .buttonStyle(.plain)
            .accessibilityLabel(alt.isEmpty ? "Image" : alt)
            .accessibilityHint("Opens the image full screen")
        } else if failed {
            Label(alt.isEmpty ? "Image not available" : alt, systemImage: "photo")
                .font(.footnote)
                .foregroundStyle(Color.muted)
        } else {
            RoundedRectangle(cornerRadius: Radius.sm, style: .continuous)
                .fill(Color(.secondarySystemBackground))
                .frame(height: 160)
        }
    }

    /// Loads through URLSession, so the full-screen viewer gets the same
    /// UIImage; AsyncImage only hands back a SwiftUI Image.
    private func load() async {
        guard let resolved else {
            failed = true
            return
        }
        do {
            let (data, _) = try await URLSession.shared.data(from: resolved)
            if let picture = UIImage(data: data) {
                image = picture
            } else {
                failed = true
            }
        } catch {
            // A cancelled task (the row scrolled away) is not a failure.
            if !Task.isCancelled {
                failed = true
            }
        }
    }
}
