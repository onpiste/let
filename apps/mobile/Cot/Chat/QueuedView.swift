import SwiftUI

/// Messages waiting for the current answer to finish; tap one to remove it.
struct QueuedView: View {
    let queue: [ChatStore.Queued]
    let onRemove: (ChatStore.Queued.ID) -> Void

    var body: some View {
        if !queue.isEmpty {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Space.sm) {
                    ForEach(queue) { message in
                        Button { onRemove(message.id) } label: {
                            Label(summary(message), systemImage: "xmark.circle.fill")
                                .font(.footnote)
                                .lineLimit(1)
                                .padding(.horizontal, Space.md)
                                .padding(.vertical, Space.xs)
                                .background(Color(.secondarySystemBackground), in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Remove queued message")
                    }
                }
                .padding(.horizontal, Space.page)
            }
            .padding(.top, Space.sm)
            .background(.bar)
            .opacity(0.8)
        }
    }

    private func summary(_ message: ChatStore.Queued) -> String {
        let files = message.attachments.count
        return files > 0 ? "\(message.text) (+\(files) file\(files > 1 ? "s" : ""))" : message.text
    }
}
