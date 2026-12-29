import SwiftUI
import UIKit

/// What a history row's menu and swipes offer (history-row-menu.tsx).
enum HistoryRowAction {
    case pin, rename, archive, export, delete
}

/// One chat in the history drawer: title and time on one line, a snippet
/// below. Swipe left to delete or archive, right to pin; long-press for
/// every action. While selecting, a tap checks it instead of opening it.
/// A reply that came while the chat wasn't open puts a dot before the title
/// and makes it bold. Mirrors `history-row.tsx`.
struct HistoryRowView: View {
    let chat: ChatSummary
    let time: String
    let current: Bool
    /// Set while selecting: whether this row is checked.
    let picked: Bool?
    let onTap: () -> Void
    let onAction: (HistoryRowAction) -> Void

    private var unread: Bool { chat.unread && !current && !chat.running }

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: Space.md) {
                if let picked {
                    Image(systemName: picked ? "checkmark.circle.fill" : "circle")
                        .foregroundStyle(picked ? Color.accentColor : Color.muted)
                }
                // Title and time on one line, the title giving way.
                VStack(alignment: .leading, spacing: Space.xxs) {
                    HStack(alignment: .firstTextBaseline, spacing: Space.sm) {
                        if unread {
                            Circle()
                                .fill(Color.brand)
                                .frame(width: 8, height: 8)
                                .alignmentGuide(.firstTextBaseline) { $0[.bottom] }
                                .accessibilityLabel("Unread")
                        }
                        // Where scheduled tasks run, apart from the user's chats.
                        if chat.tasks {
                            Image(systemName: "calendar")
                                .font(.caption)
                                .foregroundStyle(Color.muted)
                                .accessibilityLabel("Scheduled tasks")
                        }
                        if chat.main {
                            Image(systemName: "house")
                                .font(.caption)
                                .foregroundStyle(Color.muted)
                                .accessibilityHidden(true)
                        }
                        Text(chat.title)
                            .font(.subheadline)
                            .fontWeight(current || unread ? .semibold : .regular)
                            .lineLimit(1)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Group {
                            if chat.running {
                                Text("Answering…").fontWeight(.semibold).foregroundStyle(.tint)
                            } else {
                                Text(time).foregroundStyle(Color.muted).monospacedDigit()
                            }
                        }
                        .font(.caption)
                    }
                    if let snippet = chat.snippet, !snippet.isEmpty {
                        Text(snippet).font(.footnote).foregroundStyle(Color.muted).lineLimit(2)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Space.page)
            .padding(.vertical, Space.md)
            .contentShape(Rectangle())
        }
        .foregroundStyle(.primary)
        // No dividers between chats, like the web list.
        .listRowInsets(EdgeInsets())
        .listRowSeparator(.hidden)
        .listRowBackground(current ? Color(.secondarySystemBackground) : nil)
        // No full swipe: a long pull, easily meant to close the drawer,
        // would delete, and closing it sends the delete without its undo.
        // The main chat always stays, so it offers only Export.
        .swipeActions(edge: .trailing, allowsFullSwipe: false) {
            if !chat.main {
                Button("Delete", role: .destructive) { onAction(.delete) }
                Button(chat.archived ? "Unarchive" : "Archive", systemImage: "archivebox") {
                    onAction(.archive)
                }
                .tint(.indigo) // design-ok: a system swipe action, its label drawn white
            }
        }
        .swipeActions(edge: .leading) {
            if !chat.main, !chat.archived {
                pinButton.tint(.orange) // design-ok: as above
            }
        }
        .contextMenu {
            if !chat.main {
                if !chat.archived {
                    pinButton
                }
                Button("Rename", systemImage: "pencil") { onAction(.rename) }
                Button(chat.archived ? "Unarchive" : "Archive", systemImage: "archivebox") {
                    onAction(.archive)
                }
            }
            Button("Export", systemImage: "square.and.arrow.up") { onAction(.export) }
            if !chat.main {
                Button("Delete", systemImage: "trash", role: .destructive) { onAction(.delete) }
            }
        }
    }

    private var pinButton: some View {
        Button(chat.pinned ? "Unpin" : "Pin", systemImage: chat.pinned ? "pin.slash" : "pin") {
            onAction(.pin)
        }
    }
}

/// The system share sheet for files (Export).
struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]

    func makeUIViewController(context _: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    func updateUIViewController(_: UIActivityViewController, context _: Context) {}
}
