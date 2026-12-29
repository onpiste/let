import SwiftUI
import UniformTypeIdentifiers

/// A `createArtifact` call in the chat: title bar above a live preview, with
/// full screen and save/share, and "‹ 2/3 ›" when the chat holds other
/// versions of it. Mirrors artifact-card.tsx.
struct ArtifactCardView: View {
    /// The tool call id.
    let id: String
    let artifact: Artifact
    @Environment(\.artifactHistory) private var allHistory
    @State private var showsViewer = false
    /// Which version the card shows; its own until the user steps.
    @State private var picked: Int?

    private var history: ArtifactHistory? {
        allHistory[id]
    }

    private var count: Int {
        history?.versions.count ?? 1
    }

    private var index: Int {
        min(picked ?? history?.index ?? 0, count - 1)
    }

    private var shown: Artifact {
        history.flatMap { $0.versions.indices.contains(index) ? $0.versions[index] : nil } ?? artifact
    }

    var body: some View {
        let current = shown
        VStack(spacing: 0) {
            HStack(spacing: Space.xs) {
                Text(current.kind.label)
                    .font(.caption)
                    .foregroundStyle(Color.muted)
                    .padding(.horizontal, Space.sm)
                    .padding(.vertical, Space.xxs)
                    .background(Color(.systemBackground), in: Capsule())
                Text(verbatim: current.title)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if count > 1 {
                    VersionNavView(version: MessageVersion(index: index, count: count)) { delta in
                        picked = index + delta
                    }
                }
                Button { showsViewer = true } label: {
                    Image(systemName: "arrow.up.left.and.arrow.down.right")
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .accessibilityLabel("Open full screen")
                ArtifactShareButton(artifact: current)
            }
            .foregroundStyle(.primary)
            .padding(.leading, Space.md)
            .padding(.trailing, Space.xs)
            .frame(minHeight: 44)
            Divider()
            ArtifactBody(artifact: current)
                .frame(height: 360)
        }
        .background(Color(.secondarySystemBackground))
        .clipShape(RoundedRectangle(cornerRadius: Radius.md))
        .overlay(RoundedRectangle(cornerRadius: Radius.md).strokeBorder(Color(.systemGray4), lineWidth: 1))
        .fullScreenCover(isPresented: $showsViewer) {
            ArtifactViewer(artifact: current)
        }
    }
}

/// The artifact over the whole screen (artifact-viewer.tsx).
struct ArtifactViewer: View {
    let artifact: Artifact
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ArtifactBody(artifact: artifact)
                .ignoresSafeArea(edges: .bottom)
                .navigationTitle(artifact.title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItemGroup(placement: .topBarTrailing) {
                        ArtifactShareButton(artifact: artifact)
                        Button { dismiss() } label: { Image(systemName: "xmark") }
                            .accessibilityLabel("Close")
                    }
                }
        }
    }
}

/// Saves or shares the artifact as a file, the web client's Download.
private struct ArtifactShareButton: View {
    let artifact: Artifact

    var body: some View {
        ShareLink(item: ArtifactFile(artifact: artifact), preview: SharePreview(artifact.title)) {
            Image(systemName: "square.and.arrow.down")
                .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
        }
        .accessibilityLabel("Download")
    }
}

/// The artifact as a file named after its title, written when shared.
struct ArtifactFile: Transferable {
    let artifact: Artifact

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(exportedContentType: .data) { file in
            let url = FileManager.default.temporaryDirectory
                .appendingPathComponent(file.artifact.fileName)
            try Data(file.artifact.content.utf8).write(to: url, options: .atomic)
            return SentTransferredFile(url)
        }
    }
}
