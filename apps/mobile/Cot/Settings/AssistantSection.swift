import SwiftUI

/// Reply language, persona, instructions, model provider and API keys.
struct AssistantSection: View {
    let model: SettingsModel
    let settings: PublicSettings

    @State private var language = ""
    @State private var persona = Persona.defaultText
    @State private var instructions = ""
    @State private var provider = "workers-ai"
    @State private var modelName = ""
    /// The fields as loaded or last saved, to tell which ones were edited.
    @State private var savedFields: [String: JSONValue] = [:]
    @State private var keys: [String: String] = [:]
    @State private var loaded = false

    var body: some View {
        Section {
            TextField("Language (auto mirrors yours)", text: $language)
                .textInputAutocapitalization(.never)
            // Mirrors the Persona field in assistant-settings.tsx.
            VStack(alignment: .leading, spacing: Space.sm) {
                HStack(spacing: Space.sm) {
                    Text("Persona").font(.footnote).foregroundStyle(Color.muted)
                    Spacer()
                    if persona.trimmingCharacters(in: .whitespacesAndNewlines) != Persona.defaultText {
                        Button("Reset to default") { persona = Persona.defaultText }
                            .font(.footnote)
                            .buttonStyle(.borderless)
                    }
                }
                TextEditor(text: $persona)
                    .frame(minHeight: 90)
                    .onChange(of: persona) {
                        if persona.count > Persona.max {
                            persona = String(persona.prefix(Persona.max))
                        }
                    }
            }
            VStack(alignment: .leading, spacing: Space.sm) {
                Text("Instructions").font(.footnote).foregroundStyle(Color.muted)
                TextEditor(text: $instructions).frame(minHeight: 90)
            }
        } header: {
            Text("Assistant").foregroundStyle(Color.muted)
        } footer: {
            Text(
                "Its name, avatar, reply style and approvals are behind its avatar at the top of the chat. Persona: how the system prompt starts; {name} stands for the assistant's name, and tool and memory guidance always follows."
            )
            .foregroundStyle(Color.muted)
        }
        Section {
            Picker("Provider", selection: $provider) {
                ForEach(Providers.all) { Text($0.label).tag($0.id) }
            }
            .onChange(of: provider) {
                if modelName.isEmpty || !Providers.info(provider).suggestions.contains(modelName) {
                    modelName = Providers.info(provider).defaultModel
                }
            }
            if provider == "workers-ai" {
                Picker("Model", selection: $modelName) {
                    // Keep a custom id saved from the web app selectable.
                    ForEach(
                        Array(Set([modelName] + Providers.info(provider).suggestions)).sorted(),
                        id: \.self
                    ) {
                        Text($0)
                    }
                }
            } else {
                TextField("Model", text: $modelName)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
            }
            ForEach(Providers.all.filter(\.needsKey)) { info in
                HStack(spacing: Space.sm) {
                    Text("\(info.label) key")
                    SecureField(
                        settings.apiKeys[info.id].map { "••••\($0.last4)" } ?? "Not set",
                        text: binding(for: info.id)
                    )
                    .multilineTextAlignment(.trailing)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                }
            }
            Button("Save") { Task { await save() } }
                .disabled(model.busy)
        } header: {
            Text("Model").foregroundStyle(Color.muted)
        } footer: {
            // Mirrors the API keys note in assistant-settings.tsx.
            Text(
                "Keys are stored in your assistant only. A Google key is also used for web search and Deep Research, without the daily limits of the shared access."
            )
            .foregroundStyle(Color.muted)
        }
        .onAppear(perform: load)
    }

    private func binding(for provider: String) -> Binding<String> {
        Binding(get: { keys[provider] ?? "" }, set: { keys[provider] = $0 })
    }

    private func load() {
        guard !loaded else { return }
        loaded = true
        language = settings.language
        persona = settings.persona.flatMap { $0.isEmpty ? nil : $0 } ?? Persona.defaultText
        instructions = settings.instructions
        provider = settings.provider
        modelName = settings.model
        savedFields = fields
    }

    /// What the Save button covers, as `updateSettings` takes it.
    private var fields: [String: JSONValue] {
        [
            "persona": .string(persona),
            "instructions": .string(instructions),
            "language": .string(language),
            "provider": .string(provider),
            "model": .string(modelName)
        ]
    }

    /// Only edited fields are sent, so a form left open doesn't put back old
    /// values (settingsChanges in @cot/shared); a typed key replaces the
    /// stored one.
    private func save() async {
        let current = fields
        var patch = current.filter { savedFields[$0.key] != $0.value }
        if patch["provider"] != nil || patch["model"] != nil {
            patch["provider"] = current["provider"]
            patch["model"] = current["model"]
        }
        let typed = keys.filter { !$0.value.isEmpty }
        if !typed.isEmpty {
            patch["apiKeys"] = .object(typed.mapValues(JSONValue.string))
        }
        if await model.save(.object(patch)) {
            keys = [:]
            savedFields = current
        }
    }
}
