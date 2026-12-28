import Foundation
import Observation

/// The feed's stories. Mirrors `use-feed.ts`; the topics and the refresh
/// state are `ChatStore.feed`, which server events keep current.
@MainActor
@Observable
final class FeedModel {
    private(set) var items: [FeedItem]?
    private(set) var next: Int?
    var error: String?
    private var loadingMore = false
    private let store: ChatStore

    init(store: ChatStore) {
        self.store = store
    }

    func load() async {
        await run {
            let page = try await store.feedPage(after: nil)
            items = page.items
            next = page.next
            try await store.markFeedSeen()
        }
    }

    func more() async {
        guard let cursor = next, !loadingMore else { return }
        loadingMore = true
        defer { loadingMore = false }
        await run {
            let page = try await store.feedPage(after: cursor)
            // The list may have been reloaded meanwhile.
            guard next == cursor else { return }
            items = (items ?? []) + page.items
            next = page.next
        }
    }

    /// Shown at once; a failure says so and the next load puts it right.
    func like(_ item: FeedItem) async {
        let liked = !item.liked
        if let index = items?.firstIndex(where: { $0.id == item.id }) {
            items?[index].liked = liked
        }
        await run { try await store.rateFeedItem(item.id, rating: liked ? "like" : "none") }
    }

    func hide(_ item: FeedItem) async {
        items?.removeAll { $0.id == item.id }
        await run { try await store.rateFeedItem(item.id, rating: "hide") }
    }

    func run(_ action: () async throws -> Void) async {
        do {
            try await action()
            error = nil
        } catch is CancellationError {
            // The view moved on, e.g. to a newer load.
        } catch {
            self.error = error.localizedDescription
        }
    }
}
