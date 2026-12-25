import SwiftUI

/// The Feed tab: stories the assistant found on the topics the user follows,
/// newest finds first. The topics open from the toolbar, and by themselves
/// while there are none. Mirrors feed-page.tsx.
struct FeedView: View {
    let store: ChatStore
    @Binding var tab: MainTab

    @State private var model: FeedModel
    @State private var showTopics = false

    init(store: ChatStore, tab: Binding<MainTab>) {
        self.store = store
        _tab = tab
        _model = State(initialValue: FeedModel(store: store))
    }

    private var following: Bool {
        store.feed?.follows.isEmpty == false
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: Space.lg) {
                    if let error = model.error {
                        Text(error).font(.footnote).foregroundStyle(.red)
                    }
                    if let status = store.feed {
                        if following {
                            stories(status)
                        } else {
                            FeedTopicsView(store: store)
                        }
                    } else if model.error == nil {
                        ProgressView().frame(maxWidth: .infinity)
                    }
                }
                .padding(.horizontal, Space.page)
                .padding(.bottom, Space.xxxl)
            }
            .background(Color(.systemGroupedBackground))
            .refreshable { await model.run { try await store.refreshFeed() } }
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { toolbar }
        }
        .sheet(isPresented: $showTopics) { topicsSheet }
        // Reload when the stories may have changed: a refresh that ended, or
        // a topic or RSS feed dropped with its stories.
        .task(id: Version(status: store.feed)) {
            if store.feed == nil {
                store.loadFeedStatus()
            } else {
                await model.load()
            }
        }
    }

    @ViewBuilder
    private func stories(_ status: FeedStatus) -> some View {
        VStack(alignment: .leading, spacing: Space.xxs) {
            Text(status.text)
            if !status.refreshing {
                ForEach(status.skipped, id: \.self) { why in
                    Text("Not read: \(why)")
                }
            }
        }
        .font(.caption)
        .foregroundStyle(.secondary)
        if model.items?.isEmpty == true, !status.refreshing {
            Text("Nothing new yet. Cot keeps looking; broader topics find more.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        ForEach(model.items ?? []) { item in
            FeedCard(
                item: item,
                onAsk: { ask(item) },
                onLike: { Task { await model.like(item) } },
                onHide: { Task { await model.hide(item) } }
            )
        }
        if let next = model.next {
            ProgressView()
                .frame(maxWidth: .infinity)
                // A new row for each page, so each one asks for the next.
                .id("more-\(next)")
                .onAppear { Task { await model.more() } }
        }
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            Button("Refresh", systemImage: "arrow.counterclockwise") {
                Task { await model.run { try await store.refreshFeed() } }
            }
            .disabled(!following || store.feed?.refreshing == true)
        }
        ToolbarItem(placement: .principal) {
            MainTabs(tab: $tab, unseen: 0)
        }
        ToolbarItem(placement: .topBarTrailing) {
            Button("Topics", systemImage: "slider.horizontal.3") { showTopics = true }
        }
    }

    private var topicsSheet: some View {
        NavigationStack {
            ScrollView {
                FeedTopicsView(store: store).padding(Space.page)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Topics")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { showTopics = false }
                }
            }
        }
    }

    private func ask(_ item: FeedItem) {
        Task {
            await model.run {
                try await store.askAboutFeedItem(item.id)
                tab = .chat
            }
        }
    }

    private struct Version: Equatable {
        let loaded: Bool
        let refreshedAt: String?
        let follows: [String]

        init(status: FeedStatus?) {
            loaded = status != nil
            refreshedAt = status?.refreshedAt
            follows = status?.follows ?? []
        }
    }
}
