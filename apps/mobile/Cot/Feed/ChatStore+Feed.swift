import Foundation

/// The feed calls of AssistantRpc (listFeed / updateFeed / …) and its
/// status, which the tab's dot shows. Mirrors use-feed-unseen.ts.
extension ChatStore {
    func feedPage(after cursor: Int?) async throws -> FeedPage {
        let cursor = cursor.map { JSONValue.number(Double($0)) } ?? .null
        return try await socket.call("listFeed", [cursor]).decoded(as: FeedPage.self)
    }

    /// What is left out stays.
    func updateFeed(
        topics: [String]? = nil, sites: [String]? = nil, rss: [String]? = nil,
        guidance: String? = nil
    ) async throws {
        var patch: [String: JSONValue] = [:]
        for (key, list) in [("topics", topics), ("sites", sites), ("rss", rss)] {
            if let list {
                patch[key] = .array(list.map { .string($0) })
            }
        }
        if let guidance {
            patch["guidance"] = .string(guidance)
        }
        feed = try await socket.call("updateFeed", [.object(patch)])
            .decoded(as: FeedStatus.self)
    }

    func refreshFeed() async throws {
        feed = try await socket.call("refreshFeed").decoded(as: FeedStatus.self)
    }

    func markFeedSeen() async throws {
        _ = try await socket.call("markFeedSeen")
    }

    /// `rating`: "like", "none" or "hide" (FeedRating).
    func rateFeedItem(_ id: Int, rating: String) async throws {
        _ = try await socket.call("rateFeedItem", [.number(Double(id)), .string(rating)])
    }

    /// Starts a chat about the story, and shows it.
    func askAboutFeedItem(_ id: Int) async throws {
        let chat = try await socket.call("askAboutFeedItem", [.number(Double(id))])
            .decoded(as: String.self)
        show(chat: chat)
    }

    func suggestFeedTopics() async throws -> [String] {
        try await socket.call("suggestFeedTopics").decoded(as: [String].self)
    }

    /// On every (re)connect. A failure only leaves out the dot; the feed
    /// says what is wrong when it is opened.
    func loadFeedStatus() {
        Task {
            if let status = try? await socket.call("getFeedStatus").decoded(as: FeedStatus.self) {
                feed = status
            }
        }
    }

    /// A `feed` event carries the new status.
    func handleFeed(_ frame: JSONValue) {
        if let status = try? frame["status"]?.decoded(as: FeedStatus.self) {
            feed = status
        }
    }
}
