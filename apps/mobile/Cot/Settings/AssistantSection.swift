import SwiftUI

/// Name, avatar, reply style, language, persona, instructions, model provider and API keys.
struct AssistantSection: View {
    let model: SettingsModel
    let settings: PublicSettings

    @State private var name = ""
    @State private var avatar = ""
    @State private var replyStyle = "balanced"
    @State private var language = ""
    @State private var persona = Persona.defaultText
    @State private var instructions = ""
    @State private var provider = "workers-ai"
    @State private var modelName = ""
    /// The approval mode on its way to the server; nil shows the saved one.
    @State private var pendingApproval: String?
    /// The fields as loaded or last saved, to tell which ones were edited.
    @State private var savedFields: [String: JSONValue] = [:]
    @State private var keys: [String: String] = [:]
    @State private var loaded = false

    var body: some View {
        // The same rows, in the same order, as persona-fields.tsx.
        Section {
            HStack(spacing: Space.md) {
                TextField("✦", text: $avatar)
                    .font(.title2)
                    .multilineTextAlignment(.center)
                    .frame(width: 44)
                    .accessibilityLabel("Avatar")
                    .onChange(of: avatar) {
                        // AVATAR_MAX in persona.ts counts UTF-16 units.
                        while avatar.utf16.count > 16 {
                            avatar.removeLast()
                        }
                    }
                Divider()
                TextField("Name", text: $name)
            }
            Picker("Reply style", selection: $replyStyle) {
                ForEach(ReplyStyles.all, id: \.id) { Text($0.label).tag($0.id) }
            }
            TextField("Language (auto mirrors yours)", text: $language)
                .textInputAutocapitalization(.never)
            // Mirrors the Persona field in assistant-settings.tsx.
            VStack(alignment: .leading, spacing: Space.sm) {
                HStack(spacing: Space.sm) {
                    Text("Persona").font(.footnote).foregroundStyle(.secondary)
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
                Text("Instructions").font(.footnote).foregroundStyle(.secondary)
                TextEditor(text: $instructions).frame(minHeight: 90)
            }
        } header: {
            Text("Assistant")
        } footer: {
            Text(
                "Avatar: an emoji or a couple of letters; leave it empty for the spark. \(ReplyStyles.hint(replyStyle)) Persona: how the system prompt starts; {name} stands for the assistant's name, and tool and memory guidance always follows."
            )
        }
        Section {
            Picker("Commands and file writes", selection: approvalMode) {
                Text("Ask every time").tag("ask")
                Text("Auto").tag("auto")
                Text("Never ask").tag("yolo")
            }
            .disabled(pendingApproval != nil)
        } header: {
            Text("Approvals")
        } footer: {
            Text(Self.approvalHint(approvalMode.wrappedValue))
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
            Text("Model")
        } footer: {
            // Mirrors the API keys note in assistant-settings.tsx.
            Text(
                "Keys are stored in your assistant only. A Google key is also used for web search and Deep Research, without the daily limits of the shared access."
            )
        }
        .onAppear(perform: load)
    }

    /// Saved as soon as it is picked, not with the Save button further down,
    /// which was easy to miss. Mirrors approval-settings.tsx.
    private var approvalMode: Binding<String> {
        Binding(
            get: { pendingApproval ?? settings.approvalMode },
            set: { mode in
                pendingApproval = mode
                Task {
                    _ = await model.save(.object(["approvalMode": .string(mode)]))
                    pendingApproval = nil
                }
            }
        )
    }

    /// Mirrors APPROVAL_MODES in @cot/shared.
    private static func approvalHint(_ mode: String) -> String {
        switch mode {
        case "auto": "Routine sandbox work runs on its own; risky commands still ask."
        case "yolo": "Everything runs without approval. Prompt injection from web pages or email could drive commands."
        default: "Approve each command and file write."
        }
    }

    private func binding(for provider: String) -> Binding<String> {
        Binding(get: { keys[provider] ?? "" }, set: { keys[provider] = $0 })
    }

    private func load() {
        guard !loaded else { return }
        loaded = true
        name = settings.assistantName
        avatar = settings.assistantAvatar ?? ""
        replyStyle = settings.replyStyle ?? "balanced"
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
            "assistantName": .string(name),
            "assistantAvatar": .string(avatar),
            "replyStyle": .string(replyStyle),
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
