import SwiftUI
import UIKit

/// The buttons under an assistant reply, in the order of
/// `message-actions.tsx`: versions, reply, quote part, copy, regenerate
/// (tap; hold for "Regenerate with" another model, the web's chevron), read
/// aloud, thumbs up and down, share, delete.
struct MessageActions: View {
    let id: String
    let text: String
    let version: MessageVersion?
    let feedback: String?
    let onVersion: ((Int) -> Void)?
    let onReply: () -> Void
    let onQuotePart: () -> Void
    /// Answers again; with a model, that one this once.
    let onRegenerate: ((ChatModel?) -> Void)?
    let regenerateModels: [ProviderModels]
    let onFeedback: ((String?) -> Void)?
    let onDelete: (() -> Void)?
    @State private var copied = false
    private let speech = Speech.shared

    init(
        id: String, text: String, version: MessageVersion?, feedback: String?,
        onVersion: ((Int) -> Void)?, onReply: @escaping () -> Void,
        onQuotePart: @escaping () -> Void,
        onRegenerate: ((ChatModel?) -> Void)?, regenerateModels: [ProviderModels],
        onFeedback: ((String?) -> Void)?, onDelete: (() -> Void)?
    ) {
        self.id = id
        self.text = text
        self.version = version
        self.feedback = feedback
        self.onVersion = onVersion
        self.onReply = onReply
        self.onQuotePart = onQuotePart
        self.onRegenerate = onRegenerate
        self.regenerateModels = regenerateModels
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
            Button(action: onQuotePart) {
                Image(systemName: "text.quote")
            }
            .accessibilityLabel("Quote part")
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
                regenerate(onRegenerate)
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

    /// Tap answers again; the menu (hold) picks another model this once.
    @ViewBuilder
    private func regenerate(_ action: @escaping (ChatModel?) -> Void) -> some View {
        if regenerateModels.isEmpty {
            Button { action(nil) } label: {
                Image(systemName: "arrow.counterclockwise")
            }
            .accessibilityLabel("Regenerate")
        } else {
            Menu {
                Section("Regenerate with") {
                    ForEach(regenerateModels) { group in
                        Menu(group.info.label) {
                            ForEach(group.models, id: \.self) { name in
                                Button(ProviderModels.label(name)) {
                                    action(ChatModel(provider: group.info.id, model: name))
                                }
                            }
                        }
                    }
                }
            } label: {
                Image(systemName: "arrow.counterclockwise")
            } primaryAction: {
                action(nil)
            }
            .accessibilityLabel("Regenerate")
            .accessibilityHint("Hold to pick another model")
        }
    }
}
