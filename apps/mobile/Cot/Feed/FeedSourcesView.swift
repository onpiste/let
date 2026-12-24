import SwiftUI

/// Where else the feed looks: sites read through the browser extension, and
/// RSS feeds. Mirrors `feed-sources.tsx`.
struct FeedSourcesView: View {
    let store: ChatStore

    @State private var address = ""
    @State private var adding = false
    @State private var error: String?

    private var sites: [String] {
        store.feed?.sites ?? []
    }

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
            Text("Sites you're signed in to").font(.subheadline.weight(.semibold))
            Text(
                "The Cot extension opens them in a background tab of your Chrome a few times a day, reads what they show you and your topics, and closes the tab. It never posts or likes. Sites may limit accounts they think are automated."
            )
            .font(.footnote)
            .foregroundStyle(.secondary)
            ForEach(FeedSite.all) { site in
                Toggle(site.name, isOn: follows(site))
            }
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

    private func follows(_ site: FeedSite) -> Binding<Bool> {
        Binding {
            sites.contains(site.id)
        } set: { on in
            let rest = sites.filter { $0 != site.id }
            Task { await save(sites: on ? rest + [site.id] : rest) }
        }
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
    private func save(sites: [String]? = nil, rss: [String]? = nil) async -> Bool {
        do {
            try await store.updateFeed(sites: sites, rss: rss)
            error = nil
            return true
        } catch {
            self.error = error.localizedDescription
            return false
        }
    }
}
