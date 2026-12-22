import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// The message box. Return adds a line; the button sends (queues while the
/// assistant is replying), or stops the turn when the box is empty. The plus
/// button attaches files or photos, or takes one with the camera. The web counterpart is
/// `packages/chat/src/chat/composer.tsx`; keep their layouts alike.
struct ComposerView: View {
    @Binding var text: String
    @Binding var attachments: [Attachment]
    let busy: Bool
    /// The message being replied to, shown above the box.
    let replyTo: ReplyQuote?
    let onCancelReply: () -> Void
    let token: () -> String?
    let onError: (String) -> Void
    let onSend: () -> Void
    let onStop: () -> Void
    /// ↑ on a hardware keyboard in the empty box; true if it opened an edit.
    var onEditLast: () -> Bool = { false }
    @FocusState private var focused: Bool
    @State private var pickingFile = false
    @State private var pickingPhoto = false
    @State private var takingPhoto = false
    @State private var photo: PhotosPickerItem?
    @State private var voice = VoiceRecorder()
    /// Until when the box ignores text after a send. Clearing the binding
    /// while the keyboard still holds uncommitted text (pinyin marked text, a
    /// pending autocorrection) lets UIKit commit it right after, writing the
    /// sent message back into the box.
    @State private var sent: Date?

    private var canSend: Bool {
        !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !attachments.isEmpty
    }

    /// While replying, the button stops the turn only when there is nothing
    /// to queue.
    private var stopping: Bool {
        busy && !canSend
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.sm) {
            if let replyTo {
                ReplyPreview(quote: replyTo, onCancel: onCancelReply)
            }
            if !attachments.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Space.sm) {
                        ForEach(attachments) { attachment in
                            AttachmentTileView(
                                name: attachment.name,
                                image: attachment.thumbnail,
                                data: attachment.data,
                                detail: ByteCountFormatter.string(
                                    fromByteCount: Int64(attachment.size), countStyle: .file
                                ),
                                onRemove: { attachments.removeAll { $0.id == attachment.id } }
                            )
                        }
                    }
                    // Room for the remove buttons that overhang each tile.
                    .padding(.top, Space.sm)
                    .padding(.trailing, Space.sm)
                }
            }
            if voice.state != .idle {
                VoiceBarView(voice: voice) {
                    voice.confirm(token: token, onText: append, onError: onError)
                }
            } else {
                // The plus lives inside the field, as in Muse; the padding
                // keeps a single line comfortably tall.
                HStack(alignment: .bottom, spacing: Space.sm) {
                    Menu {
                        // Screenshots and copied images attach from here
                        // (the web takes them as a paste into the box).
                        if UIPasteboard.general.hasImages {
                            Button("Paste image", systemImage: "doc.on.clipboard") { pasteImages() }
                        }
                        Button("Choose file", systemImage: "doc") { pickingFile = true }
                        Button("Choose photo", systemImage: "photo") { pickingPhoto = true }
                        if CameraPicker.isAvailable {
                            Button("Take photo", systemImage: "camera") { takingPhoto = true }
                        }
                    } label: {
                        Image(systemName: "plus")
                            .font(.symbol)
                            // A plain grey: `.secondary` in a button derives
                            // from the tint and came out blue.
                            .foregroundStyle(Color.secondary)
                            .frame(width: 32, height: 32)
                            .background(Color(.tertiarySystemFill), in: Circle())
                    }
                    .accessibilityLabel("Attach files")

                    TextField("Message Cot…", text: $text, axis: .vertical)
                        .lineLimit(1 ... 6)
                        .focused($focused)
                        // One line sits centred on the 32pt buttons.
                        .padding(.vertical, 5) // spacing-ok: (32pt button - 22pt line) / 2
                        .onKeyPress(.upArrow) {
                            text.isEmpty && onEditLast() ? .handled : .ignored
                        }
                        // Esc stops a running reply, like the web's composer.
                        .onKeyPress(.escape) {
                            guard busy else { return .ignored }
                            onStop()
                            return .handled
                        }

                    trailingButton
                }
                .padding(Space.md)
                // Filled with a hairline outline, as in iMessage.
                .background(
                    Color(.secondarySystemBackground),
                    in: RoundedRectangle(cornerRadius: 28, style: .continuous)
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 28, style: .continuous)
                        .strokeBorder(Color(.systemGray4), lineWidth: 1)
                )
            }
        }
        // Same inset as the message list (ChatView.swift).
        .padding(.horizontal, Space.page)
        .padding(.vertical, Space.sm)
        // No bar behind the controls, like iMessage: the page background
        // shows through, so the keyboard's rounded corners reveal the same colour.
        .fileImporter(
            isPresented: $pickingFile,
            allowedContentTypes: [.item],
            allowsMultipleSelection: true
        ) { result in
            switch result {
            case let .success(urls): add(urls.map(read))
            case let .failure(error): onError(error.localizedDescription)
            }
        }
        .onChange(of: text) { dropEcho() }
        // Files dragged in (iPad, or from another app) attach like picked ones.
        .onDrop(of: [.item], isTargeted: nil) { providers in
            drop(providers)
            return true
        }
        // Choosing Reply moves the cursor here, ready for the follow-up.
        .onChange(of: replyTo?.id) {
            if replyTo != nil {
                focused = true
            }
        }
        .photosPicker(isPresented: $pickingPhoto, selection: $photo, matching: .images)
        .fullScreenCover(isPresented: $takingPhoto) {
            CameraPicker { image in
                add([Result { try Attachment.photo(image: image) }])
            }
            .ignoresSafeArea()
        }
        .onChange(of: photo) {
            guard let item = photo else { return }
            photo = nil
            Task {
                if let data = try? await item.loadTransferable(type: Data.self) {
                    add([Result { try Attachment.photo(data: data) }])
                } else {
                    onError("Couldn't load that photo.")
                }
            }
        }
    }

    /// Mic while the box is empty; send, queue or stop once there is something
    /// to do, as in iMessage.
    @ViewBuilder
    private var trailingButton: some View {
        if canSend || busy {
            Button {
                if canSend {
                    if !text.isEmpty {
                        sent = Date().addingTimeInterval(0.5)
                    }
                    onSend()
                } else {
                    onStop()
                }
            } label: {
                Image(systemName: stopping ? "stop.circle.fill" : "arrow.up.circle.fill")
                    .font(.symbolButton)
                    .symbolRenderingMode(.hierarchical)
                    .frame(width: 32, height: 32)
            }
            .accessibilityLabel(stopping ? "Stop" : busy ? "Queue message" : "Send")
        } else {
            Button {
                voice.start(onError: onError)
            } label: {
                Image(systemName: "mic")
                    .font(.symbol)
                    .foregroundStyle(Color.secondary)
                    .frame(width: 32, height: 32)
                    // Filled like the web's `.mic-btn`.
                    .background(Color(.tertiarySystemFill), in: Circle())
            }
            .accessibilityLabel("Voice input")
        }
    }

    /// Clears the box again when the keyboard writes the sent message back.
    /// The echo needn't match what was sent (pinyin becomes hanzi as it
    /// commits), so anything arriving within half a second of a send counts;
    /// nobody types that fast after tapping send.
    private func dropEcho() {
        guard let sent, !text.isEmpty else { return }
        self.sent = nil
        if Date() < sent {
            text = ""
        }
    }

    /// The transcript arrives after an upload; append to whatever is typed now.
    private func append(_ spoken: String) {
        text = text.isEmpty ? spoken : "\(text) \(spoken)"
    }

    private func read(_ url: URL) -> Result<Attachment, Error> {
        Result {
            // Files outside the app's sandbox need security-scoped access.
            let scoped = url.startAccessingSecurityScopedResource()
            defer {
                if scoped {
                    url.stopAccessingSecurityScopedResource()
                }
            }
            return try Attachment.make(name: url.lastPathComponent, data: Data(contentsOf: url))
        }
    }

    private func pasteImages() {
        let images = UIPasteboard.general.images ?? []
        add(images.map { image in Result { try Attachment.photo(image: image) } })
    }

    /// Reads each dropped item as a file, then attaches them together.
    private func drop(_ providers: [NSItemProvider]) {
        Task {
            var results: [Result<Attachment, Error>] = []
            for provider in providers {
                guard let type = provider.registeredTypeIdentifiers.first else { continue }
                let name = provider.suggestedName ?? "file"
                do {
                    let data = try await withCheckedThrowingContinuation {
                        (continuation: CheckedContinuation<Data, Error>) in
                        _ = provider.loadDataRepresentation(forTypeIdentifier: type) { data, error in
                            if let data {
                                continuation.resume(returning: data)
                            } else {
                                continuation.resume(throwing: error ?? CocoaError(.fileReadUnknown))
                            }
                        }
                    }
                    let ext = UTType(type)?.preferredFilenameExtension
                    let file = ext.map { name.hasSuffix(".\($0)") ? name : "\(name).\($0)" } ?? name
                    results.append(Result { try Attachment.make(name: file, data: data) })
                } catch {
                    results.append(.failure(error))
                }
            }
            add(results)
        }
    }

    private func add(_ results: [Result<Attachment, Error>]) {
        var next = attachments
        for result in results {
            switch result {
            case let .success(attachment): next.append(attachment)
            case let .failure(error): onError(error.localizedDescription); return
            }
        }
        do {
            try Attachment.check(next)
            attachments = next
        } catch {
            onError(error.localizedDescription)
        }
    }
}
