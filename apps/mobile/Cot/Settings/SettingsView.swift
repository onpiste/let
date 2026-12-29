import SwiftUI

/// A section the sheet behind the avatar opens on its own (SETTINGS_SECTIONS
/// in settings-path.ts).
enum SettingsSection: CaseIterable {
    case skills, knowledge, apps, mcp

    var title: String {
        switch self {
        case .skills: "Skills"
        case .knowledge: "Knowledge base"
        case .apps: "Apps"
        case .mcp: "Connectors"
        }
    }
}

/// Settings sheet: account and its data, assistant persona/model, skills, knowledge base, apps,
/// connectors, Telegram
/// and email. Everything is stored in the user's own assistant on the server.
struct SettingsView: View {
    let user: User
    let auth: AuthModel
    /// Show only this one.
    var section: SettingsSection?
    @State private var model: SettingsModel
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase

    init(user: User, auth: AuthModel, section: SettingsSection? = nil) {
        self.user = user
        self.auth = auth
        self.section = section
        _model = State(initialValue: SettingsModel(token: { auth.token }))
    }

    private func shows(_ item: SettingsSection) -> Bool {
        section == nil || section == item
    }

    var body: some View {
        NavigationStack {
            Form {
                if section == nil {
                    AccountSection(user: user, model: model, token: { auth.token }) {
                        dismiss()
                        Task { await auth.signOut() }
                    }
                }
                if let error = model.error {
                    Section { Text(error).foregroundStyle(Color.danger) }
                }
                if let settings = model.settings {
                    if section == nil {
                        AssistantSection(model: model, settings: settings)
                    }
                    if shows(.skills) {
                        SkillsSection(model: model)
                    }
                    if shows(.knowledge) {
                        KnowledgeSection(token: { auth.token })
                    }
                    if shows(.apps) {
                        AppsSection(model: model)
                    }
                    if shows(.mcp) {
                        McpSection(model: model)
                    }
                    if section == nil {
                        TelegramSection(model: model)
                        EmailSection(model: model)
                    }
                } else {
                    Section {
                        HStack(spacing: Space.sm) {
                            ProgressView()
                            Text(model.connected ? "Loading…" : "Connecting…")
                                .foregroundStyle(Color.muted)
                        }
                    }
                }
            }
            .navigationTitle(section?.title ?? "Settings")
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
