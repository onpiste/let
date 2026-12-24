import Foundation

/// One story in the feed (FeedItem in @cot/shared feed.ts).
struct FeedItem: Decodable, Identifiable, Equatable {
    let id: Int
    let topic: String
    let title: String
    let summary: String
    let url: String
    let source: String
    let image: String?
    let publishedAt: String?
    let foundAt: String
    var liked: Bool

    /// Where and when, e.g. "Example · 2 hr. ago".
    var byline: String {
        "\(source) · \(FeedTime.ago(publishedAt ?? foundAt))"
    }
}

/// FeedPage in @cot/shared.
struct FeedPage: Decodable {
    let items: [FeedItem]
    let next: Int?
}

/// FeedStatus in @cot/shared.
struct FeedStatus: Decodable, Equatable {
    /// `FEED_TOPIC_COUNT`, `FEED_TOPIC_LENGTH` and `FEED_GUIDANCE_LENGTH`.
    static let maxTopics = 10
    static let maxTopicLength = 60
    static let maxGuidanceLength = 500
    static let maxRss = 20

    let topics: [String]
    /// `FeedSite` keys, see `FeedSite.all`.
    let sites: [String]
    /// Addresses of RSS or Atom feeds.
    let rss: [String]
    let guidance: String
    let refreshing: Bool
    let refreshedAt: String?
    let problem: String?
    /// Sites and RSS feeds the last refresh couldn't read, each with why.
    let skipped: [String]
    let unseen: Int

    /// Everything followed (`feedLabels` in @cot/shared).
    var follows: [String] {
        topics + sites + rss
    }

    /// What the line above the stories says (feed-page.tsx `statusText`).
    var text: String {
        if refreshing {
            return "Looking for new stories…"
        }
        if let problem {
            return problem
        }
        return refreshedAt.map { "Updated \(FeedTime.ago($0))" } ?? ""
    }
}

/// A site read through the browser extension (`FEED_SITES` in @cot/shared).
struct FeedSite: Identifiable {
    let id: String
    let name: String

    static let all = [
        FeedSite(id: "x", name: "X"),
        FeedSite(id: "xiaohongshu", name: "Xiaohongshu")
    ]
}

/// `timeAgo` in the web's lib/time-ago.ts.
enum FeedTime {
    static func ago(_ iso: String, now: Date = .now) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        guard let date = formatter.date(from: iso) else { return "" }
        guard now.timeIntervalSince(date) >= 60 else { return "just now" }
        return date.formatted(.relative(presentation: .named, unitsStyle: .abbreviated))
    }
}
