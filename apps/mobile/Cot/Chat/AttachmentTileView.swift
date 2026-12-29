import QuickLook
import SwiftUI

/// One attached file: a thumbnail for an image, else a card with the file's
/// name and kind. Shown in the composer before sending (with a remove button)
/// and in the sent message. Tapping an image opens it full size; tapping a
/// file opens it in Quick Look, which shows PDFs, text and code. Mirrors
/// `packages/chat/src/chat/attachment-tile.tsx`.
struct AttachmentTileView: View {
    let name: String
    let image: UIImage?
    /// The file's bytes, for Quick Look; nil leaves the card inert.
    var data: Data?
    /// Extra text after the kind, e.g. the size.
    var detail: String?
    /// Sent images show bigger than the composer's thumbnails.
    var large = false
    var onRemove: (() -> Void)?
    @State private var viewing = false
    /// A temporary copy of the file while Quick Look shows it.
    @State private var previewURL: URL?

    private let shape = RoundedRectangle(cornerRadius: Radius.md, style: .continuous)

    var body: some View {
        tile
            .fullScreenCover(isPresented: $viewing) {
                if let image {
                    ImageViewer(image: image, name: name)
                }
            }
            .quickLookPreview($previewURL)
            .overlay(alignment: .topTrailing) {
                if let onRemove {
                    Button(action: onRemove) {
                        Image(systemName: "xmark")
                            .font(.symbolBadge)
                            .foregroundStyle(Color(.systemBackground))
                            .frame(width: 22, height: 22)
                            .background(Color.primary, in: Circle())
                            .overlay(Circle().strokeBorder(Color(.systemBackground), lineWidth: 2))
                            .touchTarget(from: 22)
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
        } else if data != nil {
            Button(action: openFile) { card }
                .buttonStyle(.plain)
                .accessibilityLabel("Open \(name)")
        } else {
            card
        }
    }

    private var card: some View {
        HStack(spacing: Space.md) {
            Image(systemName: "doc")
                .font(.symbol)
                .foregroundStyle(Color.onAccent)
                .frame(width: 36, height: 36)
                .background(Color.accentColor, in: RoundedRectangle(cornerRadius: Radius.sm, style: .continuous))
            VStack(alignment: .leading, spacing: Space.xxs) {
                Text(name)
                    .font(.footnote)
                    .lineLimit(1)
                    .truncationMode(.middle)
                Text(kindLine)
                    .font(.caption)
                    .foregroundStyle(Color.muted)
            }
        }
        .padding(.horizontal, Space.md)
        .frame(width: 200, height: 64, alignment: .leading)
        .background(Color(.secondarySystemBackground), in: shape)
        .contentShape(shape)
    }

    /// Quick Look reads files, not bytes: write a copy under its own name
    /// (the extension tells Quick Look how to show it) in a fresh folder.
    private func openFile() {
        guard let data else { return }
        let folder = FileManager.default.temporaryDirectory
            .appendingPathComponent("Attachments", isDirectory: true)
            .appendingPathComponent(UUID().uuidString, isDirectory: true)
        let url = folder.appendingPathComponent((name as NSString).lastPathComponent)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try data.write(to: url, options: .atomic)
            previewURL = url
        } catch {
            DevLog.warn("chat", "Couldn't open attachment: \(String(describing: error))")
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
