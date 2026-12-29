import SwiftUI
import UIKit

/// The buttons under an assistant reply, in the order of
/// `message-actions.tsx`: versions, reply, copy, regenerate (tap; hold for
/// "Regenerate with" another model, the web's chevron), read aloud, share.
struct MessageActions: View {
    let id: String
    let text: String
    let version: MessageVersion?
    let onVersion: ((Int) -> Void)?
    let onReply: () -> Void
    /// Answers again; with a model, that one this once.
    let onRegenerate: ((ChatModel?) -> Void)?
    let regenerateModels: [ProviderModels]
    @State private var copied = false
    private let speech = Speech.shared

    init(
        id: String, text: String, version: MessageVersion?,
        onVersion: ((Int) -> Void)?, onReply: @escaping () -> Void,
        onRegenerate: ((ChatModel?) -> Void)?, regenerateModels: [ProviderModels]
    ) {
        self.id = id
        self.text = text
        self.version = version
        self.onVersion = onVersion
        self.onReply = onReply
        self.onRegenerate = onRegenerate
        self.regenerateModels = regenerateModels
    }

    private var speaking: Bool {
        speech.speakingID == id
    }

    var body: some View {
        // Wide enough apart for 44pt targets that hardly overlap.
        HStack(spacing: Space.xl) {
            if let version, let onVersion {
                VersionNavView(version: version, onStep: onVersion)
            }
            Button(action: onReply) {
                Image(systemName: "arrowshape.turn.up.left").touchTarget(from: 16)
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
                Image(systemName: copied ? "checkmark" : "doc.on.doc").touchTarget(from: 16)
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
                Image(systemName: speaking ? "stop.fill" : "speaker.wave.2").touchTarget(from: 16)
            }
            .accessibilityLabel(speaking ? "Stop reading" : "Read aloud")
            ShareLink(item: text) {
                Image(systemName: "square.and.arrow.up").touchTarget(from: 16)
            }
            .accessibilityLabel("Share")
        }
        .font(.footnote)
        .foregroundStyle(Color.muted)
        .buttonStyle(.plain)
    }

    /// Tap answers again; the menu (hold) picks another model this once.
    @ViewBuilder
    private func regenerate(_ action: @escaping (ChatModel?) -> Void) -> some View {
        if regenerateModels.isEmpty {
            Button { action(nil) } label: {
                Image(systemName: "arrow.counterclockwise").touchTarget(from: 16)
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
                Image(systemName: "arrow.counterclockwise").touchTarget(from: 16)
            } primaryAction: {
                action(nil)
            }
            .accessibilityLabel("Regenerate")
            .accessibilityHint("Hold to pick another model")
        }
    }
}
