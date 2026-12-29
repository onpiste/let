import SwiftUI

/// The top of the sheet behind the avatar: the assistant, its state and the
/// browser it may use; the avatar opens the form that changes who it is.
/// Mirrors `assistant-header.tsx`.
struct AssistantHeader: View {
    let store: ChatStore
    @State private var editing = false

    var body: some View {
        VStack(spacing: Space.xxs) {
            Button {
                withAnimation(Motion.moving(.snappy)) { editing.toggle() }
            } label: {
                AssistantAvatar(
                    avatar: store.settings?.assistantAvatar ?? "", busy: store.working, large: true
                )
                .overlay(alignment: .bottomTrailing) {
                    Image(systemName: "pencil")
                        .font(.symbol)
                        .frame(width: 32, height: 32)
                        .background(Color(.systemGray5), in: Circle())
                        .offset(x: 4, y: 4)
                }
            }
            .buttonStyle(.plain)
            .disabled(store.settings == nil)
            .accessibilityLabel("Edit name, avatar and reply style")
            .padding(.bottom, Space.md)
            Text(store.settings?.assistantName ?? "Cot").font(.title3.weight(.semibold))
            HStack(spacing: Space.sm) {
                Circle()
                    .fill(store.connected ? Color.ok : Color.warn)
                    .frame(width: 8, height: 8)
                Text(store.statusText)
            }
            .font(.subheadline)
            .foregroundStyle(Color.muted)
            if let browser = store.browser, browser.connected {
                Label("Can use \(browser.name ?? "Chrome")", systemImage: "desktopcomputer")
                    .font(.subheadline)
                    .foregroundStyle(Color.muted)
            }
            if editing, let settings = store.settings {
                IdentityForm(store: store, settings: settings) {
                    withAnimation(Motion.moving(.snappy)) { editing = false }
                }
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.bottom, Space.lg)
    }
}

/// Who the assistant is: its mark, its name and the tone of its replies.
/// Mirrors `identity-form.tsx`.
private struct IdentityForm: View {
    let store: ChatStore
    let settings: PublicSettings
    let onDone: () -> Void
    @State private var avatar: String
    @State private var name: String
    @State private var style: String
    @State private var saving = false
    @State private var error: String?

    init(store: ChatStore, settings: PublicSettings, onDone: @escaping () -> Void) {
        self.store = store
        self.settings = settings
        self.onDone = onDone
        _avatar = State(initialValue: settings.assistantAvatar ?? "")
        _name = State(initialValue: settings.assistantName)
        _style = State(initialValue: settings.replyStyle ?? "balanced")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.md) {
            field("Avatar") {
                TextField("An emoji or a couple of letters", text: $avatar)
                    .onChange(of: avatar) {
                        // AVATAR_MAX in persona.ts counts UTF-16 units.
                        while avatar.utf16.count > 16 {
                            avatar.removeLast()
                        }
                    }
            }
            field("Name") { TextField("Name", text: $name) }
            HStack(spacing: Space.sm) {
                Text("Reply style").font(.subheadline)
                Spacer()
                Picker("Reply style", selection: $style) {
                    ForEach(ReplyStyles.all, id: \.id) { Text($0.label).tag($0.id) }
                }
                .labelsHidden()
            }
            Text(ReplyStyles.hint(style)).font(.footnote).foregroundStyle(Color.muted)
            if let error {
                Text(error).font(.footnote).foregroundStyle(Color.danger)
            }
            HStack(spacing: Space.md) {
                Spacer()
                Button("Cancel", action: onDone).buttonStyle(.quiet)
                Button("Save") { Task { await save() } }
                    .buttonStyle(.pill(.primary))
                    .disabled(saving)
            }
            .font(.subheadline)
        }
        .padding(.top, Space.lg)
    }

    private func field(_ label: String, @ViewBuilder input: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: Space.sm) {
            Text(label).font(.subheadline)
            input()
                .padding(.horizontal, Space.md)
                .padding(.vertical, Space.sm)
                .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: Radius.md))
        }
    }

    /// Sends only what was edited (settingsChanges in @cot/shared).
    private func save() async {
        var patch: [String: JSONValue] = [:]
        if avatar != settings.assistantAvatar ?? "" {
            patch["assistantAvatar"] = .string(avatar)
        }
        if name != settings.assistantName {
            patch["assistantName"] = .string(name)
        }
        if style != settings.replyStyle ?? "balanced" {
            patch["replyStyle"] = .string(style)
        }
        saving = true
        error = await store.saveSettings(patch)
        saving = false
        if error == nil {
            onDone()
        }
    }
}

/// When commands and file writes ask first; saved as soon as it is picked.
/// Mirrors `approval-mode.tsx`.
struct ApprovalModePicker: View {
    let store: ChatStore
    let saved: String
    /// The pick on its way to the server; `saved` shows again if it fails.
    @State private var pending: String?
    @State private var error: String?

    private var mode: Binding<String> {
        Binding(
            get: { pending ?? saved },
            set: { choice in
                pending = choice
                Task {
                    error = await store.saveSettings(["approvalMode": .string(choice)])
                    pending = nil
                }
            }
        )
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.xxs) {
            HStack(spacing: Space.sm) {
                Text("Commands and file writes")
                Spacer()
                Picker("Commands and file writes", selection: mode) {
                    ForEach(ApprovalModes.all, id: \.id) { Text($0.label).tag($0.id) }
                }
                .labelsHidden()
                .disabled(pending != nil)
            }
            Text(ApprovalModes.hint(mode.wrappedValue))
                .font(.footnote)
                .foregroundStyle(mode.wrappedValue == "yolo" ? Color.danger : Color.muted)
            if let error {
                Text(error).font(.footnote).foregroundStyle(Color.danger)
            }
        }
        .padding(.vertical, Space.sm)
    }
}
