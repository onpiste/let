import SwiftUI

/// Which model this chat runs on: the one in Settings, or another the user
/// can run (Workers AI, or a provider they gave a key for), for this chat
/// only. A pill under the title. Mirrors `chat-model-picker.tsx`.
struct ChatModelMenu: View {
    let settings: PublicSettings
    let model: ChatModel?
    let onPick: (ChatModel?) -> Void

    /// "@cf/openai/gpt-oss-120b" → "gpt-oss-120b".
    static func label(_ model: String) -> String {
        model.split(separator: "/").last.map(String.init) ?? model
    }

    /// One provider's models in the menu.
    private struct ProviderModels: Identifiable {
        let info: ProviderInfo
        let models: [String]
        var id: String {
            info.id
        }
    }

    private var groups: [ProviderModels] {
        Providers.all
            .filter { !$0.needsKey || settings.apiKeys[$0.id] != nil }
            .map { info in
                var models = ([info.defaultModel] + info.suggestions).filter { !$0.isEmpty }
                if info.id == settings.provider, !settings.model.isEmpty {
                    models.append(settings.model)
                }
                var seen = Set<String>()
                return ProviderModels(info: info, models: models.filter { seen.insert($0).inserted })
            }
    }

    var body: some View {
        Menu {
            Button {
                onPick(nil)
            } label: {
                if model == nil {
                    Label("\(Self.label(settings.model)) (default)", systemImage: "checkmark")
                } else {
                    Text("\(Self.label(settings.model)) (default)")
                }
            }
            ForEach(groups) { group in
                Section(group.info.label) {
                    ForEach(group.models, id: \.self) { name in
                        let choice = ChatModel(provider: group.info.id, model: name)
                        Button {
                            onPick(choice)
                        } label: {
                            if model == choice {
                                Label(Self.label(name), systemImage: "checkmark")
                            } else {
                                Text(Self.label(name))
                            }
                        }
                    }
                }
            }
        } label: {
            HStack(spacing: 4) {
                Text(Self.label(model?.model ?? settings.model))
                Image(systemName: "chevron.down").font(.caption2)
            }
            .font(.footnote)
            .foregroundStyle(.secondary)
            .padding(.horizontal, 12)
            .padding(.vertical, 5)
            .overlay(Capsule().strokeBorder(Color(.systemGray4), lineWidth: 1))
        }
        .accessibilityLabel("Model for this chat")
    }
}
