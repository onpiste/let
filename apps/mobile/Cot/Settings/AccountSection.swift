import SwiftUI

/// Who is signed in, the way out, and the account's data: export the chats,
/// download all of it, or delete all of it. Mirrors account-settings.tsx.
struct AccountSection: View {
    let user: User
    let model: SettingsModel
    let token: () -> String?
    let onSignOut: () -> Void

    @State private var exported: ExportedFile?
    @State private var exporting: Export?
    @State private var confirming = false
    @State private var typed = ""
    @State private var exportError: String?

    var body: some View {
        Section {
            LabeledContent("Signed in as") { Text(user.email).foregroundStyle(Color.muted) }
            Button("Sign out", role: .destructive, action: onSignOut)
        } header: {
            Text("Account").foregroundStyle(Color.muted)
        }
        Section {
            exportButton("Export all chats", .chats)
            exportButton("Download my data", .account)
            if let exportError {
                Text(exportError).foregroundStyle(Color.danger)
            }
            Button("Delete account…", role: .destructive) { confirming = true }
                .disabled(model.busy)
        } header: {
            Text("Your data").foregroundStyle(Color.muted)
        } footer: {
            Text(
                "Export: every chat, archived ones too, as one Markdown file. Download: chats, memories, skills and settings as one JSON file (API keys left out). Delete: erases every chat, memory, skill, setting, scheduled task, connector, Telegram bot, email address and uploaded document. It can't be undone."
            )
            .foregroundStyle(Color.muted)
        }
        .sheet(item: $exported) { file in
            ShareSheet(items: [file.url])
        }
        .alert("Delete your account?", isPresented: $confirming) {
            TextField(user.email, text: $typed)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
            Button("Delete everything", role: .destructive) {
                Task { await remove() }
            }
            .disabled(typed.trimmingCharacters(in: .whitespaces) != user.email)
            Button("Cancel", role: .cancel) { typed = "" }
        } message: {
            Text("Type \(user.email) to confirm. Everything is erased for good.")
        }
    }

    private func exportButton(_ title: String, _ export: Export) -> some View {
        Button {
            Task { await download(export) }
        } label: {
            HStack(spacing: Space.sm) {
                Text(title)
                if exporting == export {
                    Spacer()
                    ProgressView()
                }
            }
        }
        .disabled(exporting != nil)
    }

    /// Saves an export to a file to share or keep.
    private func download(_ export: Export) async {
        exporting = export
        exportError = nil
        defer { exporting = nil }
        var request = URLRequest(url: Config.url(export.path))
        if let token = token() {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard status == 200 else {
                throw AgentSocket.RPCError(message: "The download failed (\(status)).")
            }
            let url = FileManager.default.temporaryDirectory
                .appendingPathComponent(export.fileName)
            try data.write(to: url)
            exported = ExportedFile(url: url)
        } catch {
            exportError = error.localizedDescription
            DevLog.warn("settings", "Export failed: \(error.localizedDescription)")
        }
    }

    private func remove() async {
        typed = ""
        if await model.deleteAccount() {
            onSignOut()
        }
    }

    private enum Export {
        case chats, account

        /// CHATS_EXPORT_PATH and ACCOUNT_EXPORT_PATH in routes.ts.
        var path: String {
            switch self {
            case .chats: "chat/export/chats"
            case .account: "chat/export"
            }
        }

        /// chatsExportFileName and exportFileName in account.ts.
        var fileName: String {
            let day = ISO8601DateFormatter().string(from: Date()).prefix(10)
            switch self {
            case .chats: return "cot-chats-\(day).md"
            case .account: return "cot-export-\(day).json"
            }
        }
    }
}
