import SwiftUI

/// Who is signed in, the way out, and the account's data: download all of
/// it, or delete all of it. Mirrors account-settings.tsx.
struct AccountSection: View {
    let user: User
    let model: SettingsModel
    let token: () -> String?
    let onSignOut: () -> Void

    @State private var exported: ExportedFile?
    @State private var exporting = false
    @State private var confirming = false
    @State private var typed = ""
    @State private var exportError: String?

    var body: some View {
        Section {
            LabeledContent("Signed in as", value: user.email)
            Button("Sign out", role: .destructive, action: onSignOut)
        } header: {
            Text("Account")
        }
        Section {
            Button {
                Task { await download() }
            } label: {
                HStack(spacing: Space.sm) {
                    Text("Download my data")
                    if exporting {
                        Spacer()
                        ProgressView()
                    }
                }
            }
            .disabled(exporting)
            if let exportError {
                Text(exportError).foregroundStyle(.red)
            }
            Button("Delete account…", role: .destructive) { confirming = true }
                .disabled(model.busy)
        } header: {
            Text("Your data")
        } footer: {
            Text(
                "Download: chats, memories, skills and settings as one JSON file (API keys left out). Delete: erases every chat, memory, skill, setting, scheduled task, connector, Telegram bot, email address and uploaded document. It can't be undone."
            )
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

    /// ACCOUNT_EXPORT_PATH in routes.ts, saved to a file to share or keep.
    private func download() async {
        exporting = true
        exportError = nil
        defer { exporting = false }
        var request = URLRequest(url: Config.url("chat/export"))
        if let token = token() {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard status == 200 else {
                throw AgentSocket.RPCError(message: "The download failed (\(status)).")
            }
            // exportFileName in account.ts.
            let day = ISO8601DateFormatter().string(from: Date()).prefix(10)
            let url = FileManager.default.temporaryDirectory
                .appendingPathComponent("cot-export-\(day).json")
            try data.write(to: url)
            exported = ExportedFile(url: url)
        } catch {
            exportError = error.localizedDescription
            DevLog.warn("settings", "Account export failed: \(error.localizedDescription)")
        }
    }

    private func remove() async {
        typed = ""
        if await model.deleteAccount() {
            onSignOut()
        }
    }
}
