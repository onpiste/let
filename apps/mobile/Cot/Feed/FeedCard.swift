import SwiftUI

/// One story: where and when, the headline, the assistant's summary and a
/// picture, which keeps its place while it loads so nothing jumps. A tap
/// opens the page. Mirrors `feed-card.tsx`.
struct FeedCard: View {
    let item: FeedItem
    let onAsk: () -> Void
    let onLike: () -> Void
    let onHide: () -> Void
    @Environment(\.openURL) private var openURL

    var body: some View {
        VStack(alignment: .leading, spacing: Space.md) {
            Button {
                if let url = URL(string: item.url) {
                    openURL(url)
                }
            } label: {
                HStack(alignment: .top, spacing: Space.md) {
                    text
                    FeedPicture(item: item)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(.isLink)
            footer
        }
        .feedCard()
        .contextMenu {
            if let url = URL(string: item.url) {
                ShareLink(item: url)
            }
        }
    }

    private var text: some View {
        VStack(alignment: .leading, spacing: Space.xxs) {
            Text(item.byline)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .lineLimit(1)
            Text(item.title).font(.headline)
            Text(item.summary)
                .font(.subheadline)
                .padding(.top, Space.xs)
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var footer: some View {
        HStack(spacing: Space.lg) {
            Text(item.topic)
                .font(.caption)
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .padding(.horizontal, Space.sm)
                .padding(.vertical, Space.xxs)
                .background(Color(.systemGray5), in: Capsule())
            Spacer(minLength: 0)
            Button("Ask Cot", action: onAsk).font(.subheadline)
            Button(
                "More like this",
                systemImage: item.liked ? "hand.thumbsup.fill" : "hand.thumbsup",
                action: onLike
            )
            .labelStyle(.iconOnly)
            .foregroundStyle(item.liked ? Color.orange : .secondary)
            .accessibilityAddTraits(item.liked ? .isSelected : [])
            Button("Not interested", systemImage: "xmark", action: onHide)
                .labelStyle(.iconOnly)
                .foregroundStyle(.secondary)
        }
        .buttonStyle(.borderless)
    }
}

/// The search's picture, or the page's own when it gave none.
private struct FeedPicture: View {
    let item: FeedItem
    @State private var preview: String?

    var body: some View {
        AsyncImage(url: (item.image ?? preview).flatMap(URL.init(string:))) { phase in
            if let picture = phase.image {
                picture.resizable().scaledToFill()
            } else {
                Image(systemName: "newspaper").foregroundStyle(.secondary)
            }
        }
        .frame(width: 96, height: 96)
        .background(Color(.systemGray6))
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        .accessibilityHidden(true)
        .task(id: item.id) {
            if item.image == nil {
                preview = await LinkPreviewLoader.shared.preview(for: item.url)?.image
            }
        }
    }
}

extension View {
    /// The web's `.card`.
    func feedCard() -> some View {
        padding(Space.lg)
            .background(
                Color(.secondarySystemGroupedBackground),
                in: RoundedRectangle(cornerRadius: 16, style: .continuous)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .strokeBorder(Color(.systemGray5), lineWidth: 1)
            )
    }
}
