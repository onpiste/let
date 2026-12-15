import SwiftUI
import UIKit

/// Cards for the links in a message: picture, site, title and description.
/// Mirrors `link-preview.tsx`; each appears once its preview arrives.
struct LinkPreviewList: View {
    let links: [String]
    var alignment: HorizontalAlignment = .leading

    var body: some View {
        if !links.isEmpty {
            VStack(alignment: alignment, spacing: 6) {
                ForEach(links, id: \.self) { link in
                    LinkPreviewLoaderView(link: link)
                }
            }
            .padding(.top, 2)
        }
    }
}

private struct LinkPreviewLoaderView: View {
    let link: String
    @State private var preview: LinkPreview?

    var body: some View {
        Group {
            if let preview {
                LinkPreviewCard(preview: preview)
            } else {
                // Something must be on screen for `.task` to run.
                Color.clear.frame(width: 0, height: 0)
            }
        }
        .task(id: link) {
            preview = await LinkPreviewLoader.shared.preview(for: link)
        }
    }
}

/// One card (`.link-card` in chat.css): up to 320 pt wide, 14 pt corners.
private struct LinkPreviewCard: View {
    let preview: LinkPreview
    @Environment(\.openURL) private var openURL
    /// A picture that fails to load is dropped, as on the web.
    @State private var imageFailed = false

    private var host: String {
        let name = URL(string: preview.url)?.host ?? preview.url
        return name.hasPrefix("www.") ? String(name.dropFirst(4)) : name
    }

    var body: some View {
        Button {
            if let url = URL(string: preview.url) {
                openURL(url)
            }
        } label: {
            VStack(alignment: .leading, spacing: 0) {
                if let image = preview.image.flatMap(URL.init(string:)), !imageFailed {
                    Color(.secondarySystemBackground)
                        .aspectRatio(1.91, contentMode: .fit)
                        .overlay {
                            AsyncImage(url: image) { phase in
                                switch phase {
                                case let .success(picture):
                                    picture.resizable().scaledToFill()
                                case .failure:
                                    Color.clear.onAppear { imageFailed = true }
                                default:
                                    Color.clear
                                }
                            }
                        }
                        .clipped()
                }
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) {
                        if let icon = preview.icon.flatMap(URL.init(string:)) {
                            AsyncImage(url: icon) { phase in
                                phase.image?.resizable().scaledToFit()
                            }
                            .frame(width: 14, height: 14)
                            .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
                        }
                        Text(preview.siteName ?? host)
                            .lineLimit(1)
                    }
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    Text(preview.title)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.primary)
                        .lineLimit(2)
                    if let description = preview.description {
                        Text(description)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                            .lineLimit(2)
                    }
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
            }
            .frame(maxWidth: 320)
            .background(Color(.systemBackground))
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(Color(.systemGray5), lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button("Copy Link", systemImage: "doc.on.doc") {
                UIPasteboard.general.string = preview.url
            }
            ShareLink(item: preview.url) {
                Label("Share", systemImage: "square.and.arrow.up")
            }
        }
    }
}
