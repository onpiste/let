import SwiftUI
import UIKit

/// One turn: a user bubble, or the assistant's text, reasoning and tools.
/// Mirrors `message.tsx`.
struct MessageRow: View {
    let message: ChatMessage
    let toolLabels: [String: String]
    /// The reply is still arriving; hide its actions until it settles.
    var streaming = false
    /// The find bar's current match.
    var found = false
    /// Where it sits among its versions, if it has others.
    var version: MessageVersion?
    let onApproval: (String, Bool) -> Void
    /// Answers an askUser question; set on the waiting last reply only.
    var onAnswer: ((String, JSONValue) -> Void)?
    /// Quote this message in the composer for a follow-up.
    let onReply: (ReplyQuote) -> Void
    /// Scroll to the message with this id (a tapped quote's original).
    let onShowMessage: (String) -> Void
    /// Replaces this user message with the edited text and the attachments
    /// kept (nil: all); nil while busy.
    var onEdit: ((String, [Int]?) -> Void)?
    /// Answers again in place of this reply, with a model this once if
    /// given; nil while busy.
    var onRegenerate: ((ChatModel?) -> Void)?
    /// The models "Regenerate with" offers.
    var regenerateModels: [ProviderModels] = []
    /// Carries on a reply cut off at the length limit; set on the last one.
    var onContinue: (() -> Void)?
    /// Steps to another version; nil while busy.
    var onVersion: ((Int) -> Void)?
    /// Opens the edit box from outside (↑ on a hardware keyboard).
    @Binding var editing: Bool
    /// The text shown in the "Select Text" sheet, while it is open.
    @State private var selecting: SelectedText?

    private var quote: ReplyQuote? {
        ReplyQuote(message: message)
    }

    private func reply() {
        if let quote {
            onReply(quote)
        }
    }

    var body: some View {
        content
            .swipeToReply(editing || quote == nil ? nil : reply)
            .padding(found ? Space.sm : 0)
            .overlay {
                if found {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(Color.accentColor.opacity(0.5), lineWidth: 2)
                }
            }
            .sheet(item: $selecting) { SelectTextSheet(text: $0.text) }
    }

    @ViewBuilder
    private var content: some View {
        if message.isUser, editing {
            MessageEditView(
                text: message.plainText,
                files: message.attachmentPreviews.map(\.name),
                onSave: { text, keep in
                    editing = false
                    onEdit?(text, keep)
                },
                onCancel: { editing = false }
            )
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(.leading, Space.xxxl)
        } else if message.isUser {
            VStack(alignment: .trailing, spacing: Space.xs) {
                if let replyTo = message.replyTo {
                    // The bubble below overlaps the quote's bottom edge.
                    QuotedMessageView(quote: replyTo) { onShowMessage(replyTo.id) }
                        .padding(.bottom, -(Space.xs + Space.lg))
                }
                ForEach(Array(message.attachmentPreviews.enumerated()), id: \.offset) { _, file in
                    AttachmentTileView(
                        name: file.name,
                        image: file.isImage ? file.data.flatMap(UIImage.init(data:)) : nil,
                        data: file.data,
                        large: true
                    )
                    // A file-only message can be replied to and edited too.
                    .contextMenu { menu(text: file.name) }
                }
                if !message.plainText.isEmpty {
                    Text(message.plainText)
                        .padding(.horizontal, Space.lg)
                        .padding(.vertical, Space.sm)
                        .foregroundStyle(.primary)
                        .background(
                            Color.userBubble,
                            in: RoundedRectangle(cornerRadius: 18, style: .continuous)
                        )
                        // No `.textSelection`: its long press competed with the
                        // menu's (which has Copy and Select Text) and held up
                        // scrolling.
                        .contextMenu { menu(text: message.plainText) }
                }
                LinkPreviewList(
                    links: LinkPreview.previewLinks(in: message.plainText, isUser: true),
                    alignment: .trailing
                )
                if let version, let onVersion {
                    VersionNavView(version: version, onStep: onVersion)
                }
            }
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(.leading, Space.xxxl)
        } else {
            VStack(alignment: .leading, spacing: Space.block) {
                ForEach(message.items) { item in
                    switch item {
                    case let .text(_, text):
                        MarkdownView(source: text)
                            // In place of `.textSelection`, which on iOS
                            // only copies a whole paragraph.
                            .contextMenu {
                                menu(
                                    text: message.shareText,
                                    selectable: message.shareText.markdownPlainText
                                )
                            }
                    case let .reasoning(_, text, streaming):
                        ReasoningView(text: text, streaming: streaming)
                    case let .tool(_, call):
                        ToolChipView(call: call, labels: toolLabels, onApproval: onApproval, onAnswer: onAnswer)
                    }
                }
                if !streaming {
                    LinkPreviewList(
                        links: LinkPreview.previewLinks(in: message.shareText, isUser: false)
                    )
                }
                if !streaming, !message.shareText.isEmpty {
                    MessageActions(
                        id: message.id,
                        text: message.shareText,
                        version: version,
                        onVersion: onVersion,
                        onReply: reply,
                        onRegenerate: onRegenerate,
                        regenerateModels: regenerateModels
                    )
                }
                if !streaming, message.truncated, let onContinue {
                    Button(action: onContinue) {
                        Label("Continue", systemImage: "chevron.right")
                            .labelStyle(.titleAndIcon)
                            .font(.footnote.weight(.medium))
                            .padding(.horizontal, Space.md)
                            .padding(.vertical, Space.xs)
                            .overlay(Capsule().strokeBorder(Color(.systemGray4), lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    /// Long-press menu on a message: the web's buttons under it, and
    /// "Select Text" for copying part of it (`selectable`, or `text`).
    @ViewBuilder
    private func menu(text: String, selectable: String? = nil) -> some View {
        MessageMenu(
            text: text,
            onReply: reply,
            onSelect: { selecting = SelectedText(text: selectable ?? text) },
            onEdit: !message.isUser || onEdit == nil ? nil : { editing = true }
        )
    }
}

/// The text a "Select Text" sheet opens with.
private struct SelectedText: Identifiable {
    let id = UUID()
    let text: String
}

/// Long-press menu on a message: the web's reply, copy, edit and share
/// buttons under it (message-actions.tsx), and Select Text, which the web
/// does in place with the browser's selection.
private struct MessageMenu: View {
    let text: String
    let onReply: () -> Void
    let onSelect: () -> Void
    var onEdit: (() -> Void)?

    var body: some View {
        Button("Reply", systemImage: "arrowshape.turn.up.left", action: onReply)
        Button("Copy", systemImage: "doc.on.doc") {
            UIPasteboard.general.string = text
        }
        Button("Select Text", systemImage: "selection.pin.in.out", action: onSelect)
        if let onEdit {
            Button("Edit", systemImage: "pencil", action: onEdit)
        }
        ShareLink(item: text) {
            Label("Share", systemImage: "square.and.arrow.up")
        }
    }
}

/// The model's reasoning, collapsed behind a "Thinking" disclosure.
private struct ReasoningView: View {
    let text: String
    let streaming: Bool

    var body: some View {
        DisclosureGroup {
            Text(text)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.top, Space.sm)
        } label: {
            // Text only, matching the web `thinking.tsx` summary.
            Text(streaming ? "Thinking…" : "Thought")
                .font(.footnote)
                .foregroundStyle(.secondary)
                // Lines up with the tool chips' labels, past their 8pt dot.
                .padding(.leading, Space.lg)
        }
        // Grey label and chevron, not the accent (web: `thinking.tsx`).
        .tint(Color.secondary)
    }
}

/// A user message being edited in place of its bubble: its text, and its
/// attachments, any of which can be removed. Sending replaces the message
/// and everything after it with a new answer (web: message-edit.tsx).
private struct MessageEditView: View {
    let files: [String]
    /// The text, and the files left by index (nil when none was removed).
    let onSave: (String, [Int]?) -> Void
    let onCancel: () -> Void
    @State private var value: String
    @State private var kept: [Int]
    @FocusState private var focused: Bool

    init(
        text: String, files: [String],
        onSave: @escaping (String, [Int]?) -> Void, onCancel: @escaping () -> Void
    ) {
        self.files = files
        self.onSave = onSave
        self.onCancel = onCancel
        _value = State(initialValue: text)
        _kept = State(initialValue: Array(files.indices))
    }

    private var canSave: Bool {
        !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !kept.isEmpty
    }

    var body: some View {
        VStack(alignment: .trailing, spacing: Space.sm) {
            if !kept.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Space.sm) {
                        ForEach(kept, id: \.self) { index in
                            AttachmentTileView(
                                name: files[index], image: nil,
                                onRemove: { kept.removeAll { $0 == index } }
                            )
                        }
                    }
                    .padding(.top, Space.sm)
                    .padding(.trailing, Space.sm)
                }
            }
            TextField("Edit message", text: $value, axis: .vertical)
                .lineLimit(2 ... 8)
                .focused($focused)
            HStack(spacing: Space.md) {
                Button("Cancel", action: onCancel)
                Button("Send") {
                    onSave(value, kept.count == files.count ? nil : kept)
                }
                .buttonStyle(.borderedProminent)
                .disabled(!canSave)
            }
            .font(.subheadline)
        }
        .padding(Space.md)
        .background(
            Color(.secondarySystemBackground),
            in: RoundedRectangle(cornerRadius: 18, style: .continuous)
        )
        .onAppear { focused = true }
    }
}
