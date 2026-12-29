import SwiftUI

/// One story: where and when and the headline beside a picture, which keeps
/// its place while it loads so nothing jumps, then the assistant's summary
/// across the whole card. Only the headline and the picture open the page: a
/// thumb rests on the summary while reading and scrolling. Mirrors
/// `feed-card.tsx`.
struct FeedCard: View {
    let item: FeedItem
    let onAsk: () -> Void
    let onLike: () -> Void
    let onHide: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Space.md) {
            VStack(alignment: .leading, spacing: Space.sm) {
                HStack(alignment: .top, spacing: Space.md) {
                    headline
                    Button(action: open) { FeedPicture(item: item) }
                        .buttonStyle(.plain)
                        // The headline is the same link.
                        .accessibilityHidden(true)
                }
                // Softer than the headline, so headlines can be scanned.
                Text(item.summary)
                    .font(.subheadline)
                    .foregroundStyle(Color.primary.opacity(0.8))
            }
            footer
        }
        .feedCard()
        .contextMenu {
            if let url = URL(string: item.url) {
                ShareLink(item: url)
            }
        }
    }

    private func open() {
        InAppBrowser.open(item.url)
    }

    private var headline: some View {
        VStack(alignment: .leading, spacing: Space.xxs) {
            Text(item.byline)
                .font(.footnote)
                .foregroundStyle(Color.muted)
                .lineLimit(1)
            Button(action: open) {
                Text(item.title)
                    .font(.headline)
                    .multilineTextAlignment(.leading)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(.isLink)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var footer: some View {
        HStack(spacing: 0) {
            FeedTopic(name: item.topic)
            Spacer(minLength: Space.sm)
            Button(action: onAsk) {
                Text("Ask Cot")
                    .font(.subheadline.weight(.medium))
                    .fixedSize()
                    .padding(.horizontal, Space.sm)
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
            }
            Button(action: onLike) {
                icon("More like this", item.liked ? "hand.thumbsup.fill" : "hand.thumbsup")
            }
            .foregroundStyle(item.liked ? Color.accentColor : Color.muted)
            .accessibilityAddTraits(item.liked ? .isSelected : [])
            Button(action: onHide) {
                icon("Not interested", "xmark")
            }
            .foregroundStyle(Color.muted)
        }
        .buttonStyle(.borderless)
        // The buttons' touch areas reach into the card's padding, so the
        // last icon still lines up with the picture's edge.
        .padding(.trailing, -Space.md)
        .padding(.vertical, -Space.sm)
    }

    /// Large enough to hit one and not its neighbour.
    private func icon(_ title: String, _ symbol: String) -> some View {
        Label(title, systemImage: symbol)
            .labelStyle(.iconOnly)
            .font(.symbol)
            .frame(width: 44, height: 44)
            .contentShape(Rectangle())
    }
}

/// A topic's tag, on its stories and above them. The web's `.pill`.
struct FeedTopic: View {
    let name: String

    var body: some View {
        Text(name)
            .font(.caption)
            .foregroundStyle(Color.muted)
            .lineLimit(1)
            .padding(.horizontal, Space.sm)
            .padding(.vertical, Space.xxs)
            .background(Color(.systemGray5), in: Capsule())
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
                Image(systemName: "newspaper").foregroundStyle(Color.muted)
            }
        }
        .frame(width: 80, height: 80)
        .background(Color(.systemGray6))
        .clipShape(RoundedRectangle(cornerRadius: Radius.md, style: .continuous))
        // The clip hides a wide picture's overflow but leaves it tappable.
        .contentShape(Rectangle())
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
                in: RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
            )
            .overlay(
                RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
                    .strokeBorder(Color(.systemGray5), lineWidth: 1)
            )
    }
}
