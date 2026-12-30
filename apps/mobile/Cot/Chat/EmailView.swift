import SwiftUI

/// One email: the assistant's summary, what to do with it, and the email
/// itself, as the sender laid it out or else as plain text. Opening it marks it read. Mirrors email-view.tsx.
struct EmailView: View {
    let store: ChatStore
    let id: Int
    /// Called once "Ask Cot" has started a chat about it.
    let onAsked: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var email: InboxEmail?
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.md) {
                if let error {
                    Text(error).font(.footnote).foregroundStyle(Color.danger)
                }
                if let email {
                    content(email)
                }
            }
            .padding(Space.lg)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .overlay {
            if email == nil, error == nil {
                ProgressView()
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    @ViewBuilder
    private func content(_ email: InboxEmail) -> some View {
        Text(email.subject.isEmpty ? "(no subject)" : email.subject)
            .font(.title3.weight(.semibold))
        Text("\(email.senderText) · \(email.receivedText)")
            .font(.footnote).foregroundStyle(Color.muted)
        if !email.trusted {
            Text("Not from you or a trusted sender. Be careful with links and requests in it.")
                .font(.footnote).foregroundStyle(Color.danger)
        }
        if let summary = email.summary {
            VStack(alignment: .leading, spacing: Space.sm) {
                if let label = email.categoryLabel {
                    CategoryPill(label: label, action: email.category == "action")
                }
                Text(summary).font(.subheadline)
            }
            .padding(Space.md)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: Radius.md))
        }
        HStack(spacing: Space.lg) {
            Button(email.archived ? "Move to inbox" : "Archive") {
                Task { await archive(email) }
            }
            .buttonStyle(.quiet)
            Button("Ask Cot") { Task { await ask(email) } }
                .buttonStyle(.pill(.primary))
        }
        .disabled(busy)
        if let attachments = email.attachments, !attachments.isEmpty {
            Text("Attachments (not kept): \(attachments.joined(separator: ", "))")
                .font(.caption).foregroundStyle(Color.muted)
        }
        if let page = email.page {
            if page.imagesBlocked {
                HStack(spacing: Space.sm) {
                    Text("Images are hidden so the sender can’t tell you opened this.")
                        .font(.caption).foregroundStyle(Color.muted)
                    Button("Show images") { Task { await load(remoteImages: true) } }
                        .buttonStyle(.quiet)
                }
            }
            EmailPageView(html: page.html, trusted: email.trusted)
        } else if let body = email.body, !body.isEmpty {
            Text(verbatim: body)
                .font(.subheadline)
                .textSelection(.enabled)
        } else {
            Text("This email has no text.")
                .font(.subheadline).foregroundStyle(Color.muted)
        }
    }

    private func load(remoteImages: Bool = false) async {
        do {
            email = try await store.openEmail(id, remoteImages: remoteImages)
            if email == nil {
                error = "That email is no longer in the inbox."
            }
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func archive(_ email: InboxEmail) async {
        busy = true
        defer { busy = false }
        do {
            try await store.archiveEmail(email.id, archived: !email.archived)
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func ask(_ email: InboxEmail) async {
        busy = true
        defer { busy = false }
        do {
            try await store.askAboutEmail(email.id)
            onAsked()
        } catch {
            self.error = error.localizedDescription
        }
    }
}
