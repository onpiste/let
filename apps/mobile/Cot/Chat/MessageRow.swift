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
    /// Quote this message in the composer for a follow-up.
    let onReply: (ReplyQuote) -> Void
    /// Scroll to the message with this id (a tapped quote's original).
    let onShowMessage: (String) -> Void
    /// Replaces this user message with the edited text and the attachments
    /// kept (nil: all); nil while busy.
    var onEdit: ((String, [Int]?) -> Void)?
    /// Answers the last user message again; set on the last reply only.
    var onRegenerate: (() -> Void)?
    /// Steps to another version; nil while busy.
    var onVersion: ((Int) -> Void)?
    /// Thumbs up ("good"), down ("bad") or nil; set on replies.
    var onFeedback: ((String?) -> Void)?
    /// Deletes it (a user message with its replies); nil while busy.
    var onDelete: (() -> Void)?
    /// Opens the edit box from outside (↑ on a hardware keyboard).
    @Binding var editing: Bool
    @State private var confirmingDelete = false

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
            .padding(found ? 6 : 0)
            .overlay {
                if found {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(Color.accentColor.opacity(0.5), lineWidth: 2)
                }
            }
            .confirmationDialog(
                message.isUser ? "Delete this message and its reply?" : "Delete this reply?",
                isPresented: $confirmingDelete,
                titleVisibility: .visible
            ) {
                Button("Delete", role: .destructive) { onDelete?() }
            }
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
            .padding(.leading, 48)
        } else if message.isUser {
            VStack(alignment: .trailing, spacing: 4) {
                if let replyTo = message.replyTo {
                    QuotedMessageView(quote: replyTo) { onShowMessage(replyTo.id) }
                        .padding(.bottom, 4)
                }
                ForEach(Array(message.attachmentPreviews.enumerated()), id: \.offset) { _, file in
                    AttachmentTileView(
                        name: file.name,
                        image: file.isImage ? file.data.flatMap(UIImage.init(data:)) : nil,
                        data: file.data,
                        large: true
                    )
                    // A file-only message can be replied to, edited and deleted too.
                    .contextMenu { menu(text: file.name) }
                }
                if !message.plainText.isEmpty {
                    Text(message.plainText)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .foregroundStyle(.white)
                        .background(
                            Color.accentColor,
                            in: RoundedRectangle(cornerRadius: 18, style: .continuous)
                        )
                        .textSelection(.enabled)
                        .contextMenu { menu(text: message.plainText) }
                }
                if let version, let onVersion {
                    VersionNavView(version: version, onStep: onVersion)
                }
            }
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(.leading, 48)
        } else {
            VStack(alignment: .leading, spacing: 10) {
                ForEach(message.items) { item in
                    switch item {
                    case let .text(_, text):
                        MarkdownView(source: text)
                    case let .reasoning(_, text, streaming):
                        ReasoningView(text: text, streaming: streaming)
                    case let .tool(_, call):
                        ToolChipView(call: call, labels: toolLabels, onApproval: onApproval)
                    }
                }
                if !streaming, !message.shareText.isEmpty {
                    MessageActions(
                        id: message.id,
                        text: message.shareText,
                        version: version,
                        feedback: message.feedback,
                        onVersion: onVersion,
                        onReply: reply,
                        onRegenerate: onRegenerate,
                        onFeedback: onFeedback,
                        onDelete: onDelete == nil ? nil : { confirmingDelete = true }
                    )
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    /// Long-press menu on a user bubble: the web's buttons under it.
    @ViewBuilder
    private func menu(text: String) -> some View {
        MessageMenu(
            text: text,
            onReply: reply,
            onEdit: onEdit == nil ? nil : { editing = true },
            onDelete: onDelete == nil ? nil : { confirmingDelete = true }
        )
    }
}

/// The buttons under an assistant reply, in the order of
/// `message-actions.tsx`: versions, reply, copy, regenerate (the last
/// reply), read aloud, thumbs up and down, share, delete.
private struct MessageActions: View {
    let id: String
    let text: String
    let version: MessageVersion?
    let feedback: String?
    let onVersion: ((Int) -> Void)?
    let onReply: () -> Void
    let onRegenerate: (() -> Void)?
    let onFeedback: ((String?) -> Void)?
    let onDelete: (() -> Void)?
    @State private var copied = false
    private let speech = Speech.shared

    init(
        id: String, text: String, version: MessageVersion?, feedback: String?,
        onVersion: ((Int) -> Void)?, onReply: @escaping () -> Void,
        onRegenerate: (() -> Void)?, onFeedback: ((String?) -> Void)?,
        onDelete: (() -> Void)?
    ) {
        self.id = id
        self.text = text
        self.version = version
        self.feedback = feedback
        self.onVersion = onVersion
        self.onReply = onReply
        self.onRegenerate = onRegenerate
        self.onFeedback = onFeedback
        self.onDelete = onDelete
    }

    private var speaking: Bool {
        speech.speakingID == id
    }

    var body: some View {
        HStack(spacing: 16) {
            if let version, let onVersion {
                VersionNavView(version: version, onStep: onVersion)
            }
            Button(action: onReply) {
                Image(systemName: "arrowshape.turn.up.left")
            }
            .accessibilityLabel("Reply")
            Button {
                UIPasteboard.general.string = text
                copied = true
                Task {
                    try? await Task.sleep(for: .seconds(1.5))
                    copied = false
                }
            } label: {
                Image(systemName: copied ? "checkmark" : "doc.on.doc")
            }
            .accessibilityLabel(copied ? "Copied" : "Copy")
            .sensoryFeedback(.success, trigger: copied) { _, new in new }
            if let onRegenerate {
                Button(action: onRegenerate) {
                    Image(systemName: "arrow.counterclockwise")
                }
                .accessibilityLabel("Regenerate")
            }
            Button {
                if speaking {
                    speech.stop()
                } else {
                    speech.speak(id, markdown: text)
                }
            } label: {
                Image(systemName: speaking ? "stop.fill" : "speaker.wave.2")
            }
            .accessibilityLabel(speaking ? "Stop reading" : "Read aloud")
            if let onFeedback {
                Button {
                    onFeedback(feedback == "good" ? nil : "good")
                } label: {
                    Image(systemName: feedback == "good" ? "hand.thumbsup.fill" : "hand.thumbsup")
                }
                .foregroundStyle(feedback == "good" ? Color.accentColor : .secondary)
                .accessibilityLabel(feedback == "good" ? "Remove good response" : "Good response")
                Button {
                    onFeedback(feedback == "bad" ? nil : "bad")
                } label: {
                    Image(systemName: feedback == "bad" ? "hand.thumbsdown.fill" : "hand.thumbsdown")
                }
                .foregroundStyle(feedback == "bad" ? Color.accentColor : .secondary)
                .accessibilityLabel(feedback == "bad" ? "Remove bad response" : "Bad response")
            }
            ShareLink(item: text) {
                Image(systemName: "square.and.arrow.up")
            }
            .accessibilityLabel("Share")
            if let onDelete {
                Button(action: onDelete) {
                    Image(systemName: "trash")
                }
                .accessibilityLabel("Delete")
            }
        }
        .font(.footnote)
        .foregroundStyle(.secondary)
        .buttonStyle(.plain)
    }
}

/// Long-press menu on a user bubble: the web's reply, copy, edit, share and
/// delete buttons under it (message-actions.tsx).
private struct MessageMenu: View {
    let text: String
    let onReply: () -> Void
    var onEdit: (() -> Void)?
    var onDelete: (() -> Void)?

    var body: some View {
        Button("Reply", systemImage: "arrowshape.turn.up.left", action: onReply)
        Button("Copy", systemImage: "doc.on.doc") {
            UIPasteboard.general.string = text
        }
        if let onEdit {
            Button("Edit", systemImage: "pencil", action: onEdit)
        }
        ShareLink(item: text) {
            Label("Share", systemImage: "square.and.arrow.up")
        }
        if let onDelete {
            Button("Delete", systemImage: "trash", role: .destructive, action: onDelete)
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
                .padding(.top, 4)
        } label: {
            // Text only, matching the web `thinking.tsx` summary.
            Text(streaming ? "Thinking…" : "Thought")
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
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
        VStack(alignment: .trailing, spacing: 8) {
            if !kept.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(kept, id: \.self) { index in
                            AttachmentTileView(
                                name: files[index], image: nil,
                                onRemove: { kept.removeAll { $0 == index } }
                            )
                        }
                    }
                    .padding(.top, 6)
                    .padding(.trailing, 6)
                }
            }
            TextField("Edit message", text: $value, axis: .vertical)
                .lineLimit(2 ... 8)
                .focused($focused)
            HStack(spacing: 12) {
                Button("Cancel", action: onCancel)
                Button("Send") {
                    onSave(value, kept.count == files.count ? nil : kept)
                }
                .buttonStyle(.borderedProminent)
                .disabled(!canSave)
            }
            .font(.subheadline)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(
            Color(.secondarySystemBackground),
            in: RoundedRectangle(cornerRadius: 18, style: .continuous)
        )
        .onAppear { focused = true }
    }
}
