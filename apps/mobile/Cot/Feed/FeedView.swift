import SwiftUI

/// The Feed tab: stories the assistant went looking for, newest finds first.
/// It chooses the topics itself, so there is nothing to set up. Mirrors
/// feed-page.tsx.
struct FeedView: View {
    let store: ChatStore
    /// Shows the chat, once "Ask Cot" started one.
    let onAsked: () -> Void

    @State private var model: FeedModel

    init(store: ChatStore, onAsked: @escaping () -> Void) {
        self.store = store
        self.onAsked = onAsked
        _model = State(initialValue: FeedModel(store: store))
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: Space.lg) {
                    if let error = model.error {
                        Text(error).font(.footnote).foregroundStyle(Color.danger)
                    }
                    if let status = store.feed {
                        stories(status)
                    } else if model.error == nil {
                        ProgressView().frame(maxWidth: .infinity)
                    }
                }
                .padding(.horizontal, Space.page)
                .padding(.bottom, Space.xxxl)
            }
            .background(Color(.systemGroupedBackground))
            .refreshable { await model.run { try await store.refreshFeed() } }
            .navigationTitle("Feed")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { toolbar }
        }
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
        VStack(alignment: .leading, spacing: Space.sm) {
            Text(status.text)
            if !status.topics.isEmpty {
                topics(status.topics)
            }
            if !status.refreshing {
                ForEach(status.skipped, id: \.self) { why in
                    Text("Not read: \(why)")
                }
            }
        }
        .font(.caption)
        .foregroundStyle(Color.muted)
        if model.items?.isEmpty == true, !status.refreshing {
            Text(
                "Nothing yet. Cot chooses what to explore from your chats and memories, and keeps looking. You can also tell it in a chat what to follow."
            )
            .font(.subheadline)
            .foregroundStyle(Color.muted)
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

    /// One line that scrolls sideways to the screen's edges, however many
    /// topics there are.
    private func topics(_ names: [String]) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Space.sm) {
                Text("Exploring")
                ForEach(names, id: \.self) { FeedTopic(name: $0) }
            }
        }
        .contentMargins(.horizontal, Space.page, for: .scrollContent)
        .padding(.horizontal, -Space.page)
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Button("Refresh", systemImage: "arrow.counterclockwise") {
                Task { await model.run { try await store.refreshFeed() } }
            }
            .disabled(store.feed?.refreshing != false)
        }
    }

    private func ask(_ item: FeedItem) {
        Task {
            await model.run {
                try await store.askAboutFeedItem(item.id)
                onAsked()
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
