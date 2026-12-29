import SwiftUI

/// The assistant's mailbox: Inbox / Archived, newest first; tap one to read
/// it. The Mail tab, and a sheet from the assistant's page, a new-mail banner
/// or a push alert (then straight to `openID`). Reloads when the unread count changes, i.e. on new
/// mail or a change on another device. Mirrors inbox-page.tsx.
struct InboxView: View {
    let store: ChatStore
    /// An email to open at once, from a banner or push alert.
    let openID: Int?
    /// The Mail tab rather than a sheet, so there is nothing to close.
    var isTab = false
    /// Called after "Ask Cot" started a chat, to show it.
    let onAsked: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var archived = false
    @State private var emails: [InboxEmail]?
    @State private var more = false
    @State private var path: [Int] = []
    @State private var error: String?

    var body: some View {
        NavigationStack(path: $path) {
            List {
                HStack(spacing: Space.sm) {
                    Picker("Mailbox", selection: $archived) {
                        Text("Inbox").tag(false)
                        Text("Archived").tag(true)
                    }
                    .pickerStyle(.segmented)
                    .fixedSize()
                    Spacer()
                    if !archived, store.unreadEmails > 0 {
                        // The `inbox` event that follows reloads the list.
                        Button("Mark all read") { Task { await markAllRead() } }
                            .buttonStyle(.borderless)
                            .font(.subheadline)
                    }
                }
                .listRowSeparator(.hidden)
                if let error {
                    Text(error).font(.footnote).foregroundStyle(Color.danger)
                }
                if emails?.isEmpty == true {
                    Text(archived ? "Nothing archived." :
                        "No mail yet. Your address is in Settings.")
                        .foregroundStyle(Color.muted)
                }
                ForEach(emails ?? []) { email in
                    NavigationLink(value: email.id) { EmailRow(email: email) }
                }
                if more {
                    Button("Older mail") { Task { await loadMore() } }
                }
            }
            .listStyle(.plain)
            .overlay {
                if emails == nil, error == nil {
                    ProgressView()
                }
            }
            .navigationTitle("Mail")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if !isTab {
                    ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } }
                }
            }
            .navigationDestination(for: Int.self) { id in
                EmailView(store: store, id: id) {
                    if !isTab {
                        dismiss()
                    }
                    onAsked()
                }
            }
            .task(id: archived) { await load() }
            .onChange(of: store.unreadEmails) { Task { await load() } }
            .onAppear {
                if let openID, path.isEmpty {
                    path = [openID]
                }
            }
        }
    }

    private func load() async {
        do {
            let page = try await store.inbox(archived: archived)
            emails = page.emails
            more = page.more
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func markAllRead() async {
        do {
            try await store.markAllEmailsRead()
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func loadMore() async {
        do {
            let page = try await store.inbox(archived: archived, offset: emails?.count ?? 0)
            emails = (emails ?? []) + page.emails
            more = page.more
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// One email in the list: sender, subject and the assistant's summary.
/// Mirrors email-row.tsx.
private struct EmailRow: View {
    let email: InboxEmail

    var body: some View {
        VStack(alignment: .leading, spacing: Space.xxs) {
            HStack(spacing: Space.sm) {
                Text(email.senderText)
                    .font(.footnote)
                    .foregroundStyle(email.read ? Color.muted : .primary)
                    .lineLimit(1)
                Spacer()
                Text(email.receivedText).font(.caption).foregroundStyle(Color.muted)
            }
            Text(email.subject.isEmpty ? "(no subject)" : email.subject)
                .fontWeight(email.read ? .regular : .semibold)
            if let summary = email.summary {
                Text(summary).font(.footnote).foregroundStyle(Color.muted).lineLimit(2)
            }
            if let label = email.categoryLabel {
                CategoryPill(label: label, action: email.category == "action")
            }
        }
        .padding(.vertical, Space.xxs)
    }
}

/// The assistant's sorting, as a small pill (`.pill` in inbox.css).
struct CategoryPill: View {
    let label: String
    let action: Bool

    var body: some View {
        Text(label)
            .font(.caption)
            .padding(.horizontal, Space.sm)
            .padding(.vertical, Space.xxs)
            .foregroundStyle(action ? Color.accentColor : Color.muted)
            .background(
                action ? Color.brand.opacity(0.15) : Color(.systemGray5),
                in: Capsule()
            )
    }
}
