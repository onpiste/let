import SwiftUI

/// One attached file: a thumbnail for an image, else a card with the file's
/// name and kind. Shown in the composer before sending (with a remove button)
/// and in the sent message; tapping an image opens it full size. Mirrors
/// `packages/chat/src/chat/attachment-tile.tsx`.
struct AttachmentTileView: View {
    let name: String
    let image: UIImage?
    /// Extra text after the kind, e.g. the size.
    var detail: String?
    /// Sent images show bigger than the composer's thumbnails.
    var large = false
    var onRemove: (() -> Void)?
    @State private var viewing = false

    private let shape = RoundedRectangle(cornerRadius: 12, style: .continuous)

    var body: some View {
        tile
            .fullScreenCover(isPresented: $viewing) {
                if let image {
                    ImageViewer(image: image, name: name)
                }
            }
            .overlay(alignment: .topTrailing) {
                if let onRemove {
                    Button(action: onRemove) {
                        Image(systemName: "xmark")
                            .font(.system(size: 9, weight: .bold))
                            .foregroundStyle(Color(.systemBackground))
                            .frame(width: 22, height: 22)
                            .background(Color.primary, in: Circle())
                            .overlay(Circle().strokeBorder(Color(.systemBackground), lineWidth: 2))
                    }
                    .buttonStyle(.plain)
                    .offset(x: 6, y: -6)
                    .accessibilityLabel("Remove \(name)")
                }
            }
    }

    @ViewBuilder
    private var tile: some View {
        if let image {
            Button { viewing = true } label: {
                thumbnail(image)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("View \(name)")
        } else {
            HStack(spacing: 10) {
                Image(systemName: "doc")
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(.white)
                    .frame(width: 36, height: 36)
                    .background(Color.accentColor, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(name)
                        .font(.footnote)
                        .lineLimit(1)
                        .truncationMode(.middle)
                    Text(kindLine)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(.leading, 10)
            .padding(.trailing, 12)
            .frame(width: 200, height: 64, alignment: .leading)
            .background(Color(.secondarySystemBackground), in: shape)
        }
    }

    @ViewBuilder
    private func thumbnail(_ image: UIImage) -> some View {
        if large {
            Image(uiImage: image)
                .resizable()
                .scaledToFit()
                .frame(maxWidth: 240, maxHeight: 240)
                .clipShape(shape)
        } else {
            Image(uiImage: image)
                .resizable()
                .scaledToFill()
                .frame(width: 64, height: 64)
                .clipShape(shape)
        }
    }

    /// "PDF", "CSV · 12 KB"…, like `fileKind` on the web.
    private var kindLine: String {
        let ext = (name as NSString).pathExtension
        let kind = ext.isEmpty || ext.count > 5 ? "FILE" : ext.uppercased()
        return detail.map { "\(kind) · \($0)" } ?? kind
    }
}
