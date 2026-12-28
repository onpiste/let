import SwiftUI

/// One provider's models in a model menu (`ModelGroup` in
/// model-choices.ts): the "Regenerate with" menu.
struct ProviderModels: Identifiable {
    /// "@cf/openai/gpt-oss-120b" → "gpt-oss-120b".
    static func label(_ model: String) -> String {
        model.split(separator: "/").last.map(String.init) ?? model
    }

    let info: ProviderInfo
    let models: [String]
    var id: String {
        info.id
    }

    /// Workers AI and each provider the user gave a key for (`modelChoices`).
    static func usable(_ settings: PublicSettings) -> [ProviderModels] {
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
}
