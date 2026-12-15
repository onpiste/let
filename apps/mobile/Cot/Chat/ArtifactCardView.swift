import SwiftUI
import UniformTypeIdentifiers

/// A `createArtifact` call in the chat: title bar above a live preview, with
/// full screen and save/share. Mirrors artifact-card.tsx.
struct ArtifactCardView: View {
    let artifact: Artifact
    @State private var showsViewer = false

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 4) {
                Text(artifact.kind.label)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 1)
                    .background(Color(.systemBackground), in: Capsule())
                Text(verbatim: artifact.title)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button { showsViewer = true } label: {
                    Image(systemName: "arrow.up.left.and.arrow.down.right")
                        .frame(width: 34, height: 34)
                }
                .accessibilityLabel("Open full screen")
                ArtifactShareButton(artifact: artifact)
            }
            .foregroundStyle(.primary)
            .padding(.leading, 12)
            .padding(.trailing, 4)
            .frame(minHeight: 40)
            Divider()
            ArtifactBody(artifact: artifact)
                .frame(height: 360)
        }
        .background(Color(.secondarySystemBackground))
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color(.systemGray4), lineWidth: 1))
        .padding(.vertical, 6)
        .fullScreenCover(isPresented: $showsViewer) {
            ArtifactViewer(artifact: artifact)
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
                .frame(width: 34, height: 34)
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
