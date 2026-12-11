import SwiftUI

/// Settings sheet: account, assistant persona/model, skills, knowledge base, apps,
/// connectors, Telegram,
/// email and archived chats. Everything is stored in the user's own assistant on the server.
struct SettingsView: View {
    let user: User
    let auth: AuthModel
    /// The chat page's store, for Archived chats, which open in it.
    let chats: ChatStore
    @State private var model: SettingsModel
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase

    init(user: User, auth: AuthModel, chats: ChatStore) {
        self.user = user
        self.auth = auth
        self.chats = chats
        _model = State(initialValue: SettingsModel(token: { auth.token }))
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Account") {
                    LabeledContent("Signed in as", value: user.email)
                    Button("Sign out", role: .destructive) {
                        dismiss()
                        Task { await auth.signOut() }
                    }
                }
                if let error = model.error {
                    Section { Text(error).foregroundStyle(.red) }
                }
                if let settings = model.settings {
                    AssistantSection(model: model, settings: settings)
                    SkillsSection(model: model)
                    KnowledgeSection(token: { auth.token })
                    AppsSection(model: model)
                    McpSection(model: model)
                    TelegramSection(model: model)
                    EmailSection(model: model)
                    Section {
                        NavigationLink("Archived chats") {
                            ArchivedChatsView(store: chats) { dismiss() }
                        }
                    } footer: {
                        Text("Archive a chat by swiping it in the history. It leaves the list and search but keeps its messages.")
                    }
                } else {
                    Section {
                        HStack {
                            ProgressView()
                            Text(model.connected ? "Loading…" : "Connecting…")
                                .foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
        .task { model.start() }
        .onDisappear { model.stop() }
        .onChange(of: scenePhase) {
            // Back from Telegram: pick up the claim.
            if scenePhase == .active {
                model.reconnect()
                Task {
                    await model.refreshTelegram()
                    // Back from an app's sign-in page.
                    await model.refreshApps()
                }
            }
        }
    }
}
