import SwiftUI

/// The RSS feeds the user subscribed to. Mirrors `feed-rss.tsx`.
struct FeedRssView: View {
    let store: ChatStore

    @State private var address = ""
    @State private var adding = false
    @State private var error: String?

    private var rss: [String] {
        store.feed?.rss ?? []
    }

    private var full: Bool {
        rss.count >= FeedStatus.maxRss
    }

    private var trimmed: String {
        address.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.md) {
            Text("RSS feeds").font(.subheadline.weight(.semibold))
            if !rss.isEmpty {
                ChipFlow {
                    ForEach(rss, id: \.self) { url in
                        FollowedChip(name: Self.name(of: url), action: "Remove") {
                            Task { await save(rss: rss.filter { $0 != url }) }
                        }
                    }
                }
            }
            HStack(spacing: Space.sm) {
                TextField(
                    full ? "\(FeedStatus.maxRss) feeds is the most" : "Website or RSS address",
                    text: $address
                )
                .textFieldStyle(.roundedBorder)
                .keyboardType(.URL)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.done)
                .onSubmit(add)
                .disabled(full)
                Button("Add", action: add)
                    .buttonStyle(.borderedProminent)
                    .buttonBorderShape(.capsule)
                    .disabled(full || adding || trimmed.isEmpty)
            }
            if let error {
                Text(error).font(.footnote).foregroundStyle(.red)
            }
        }
    }

    /// `rssName` in @cot/shared: the address without the ceremony.
    static func name(of address: String) -> String {
        guard let url = URL(string: address), let host = url.host() else { return address }
        let site = host.hasPrefix("www.") ? String(host.dropFirst(4)) : host
        let path = url.path()
        return site + (path.hasSuffix("/") ? String(path.dropLast()) : path)
    }

    private func add() {
        guard !trimmed.isEmpty, !full, !adding else { return }
        adding = true
        Task {
            // A wrong address stays, to be put right.
            if await save(rss: rss + [trimmed]) {
                address = ""
            }
            adding = false
        }
    }

    /// Whether it was saved.
    @discardableResult
    private func save(rss: [String]) async -> Bool {
        do {
            try await store.updateFeed(rss: rss)
            error = nil
            return true
        } catch {
            self.error = error.localizedDescription
            return false
        }
    }
}
