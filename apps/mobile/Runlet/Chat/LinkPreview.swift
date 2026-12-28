import Foundation

/// A page's card under a chat message: `LinkPreview` in
/// packages/shared/src/link-preview.ts, from the Worker's
/// `LINK_PREVIEW_ROUTE`.
struct LinkPreview: Decodable, Equatable {
    let url: String
    let title: String
    let description: String?
    let image: String?
    let siteName: String?
    let icon: String?

    /// Cards under one message, at most (`MAX_LINK_PREVIEWS`).
    static let maxCards = 3

    /// `LINK` in link-preview.ts: a bare or Markdown link.
    private static let linkPattern = try! NSRegularExpression(
        pattern: #"https?://[^\s<>"'`()\[\]{}]+"#, options: [.caseInsensitive]
    )
    private static let trailing = try! NSRegularExpression(pattern: #"[.,;:!?*_~]+$"#)
    private static let host = try! NSRegularExpression(
        pattern: #"^https?://(?:[^@/?#]*@)?([^/?#:]+)"#, options: [.caseInsensitive]
    )

    /// The distinct http(s) links in a message's text, in order
    /// (`messageLinks`).
    static func links(in text: String) -> [String] {
        var links: [String] = []
        let all = NSRange(text.startIndex..., in: text)
        for match in linkPattern.matches(in: text, range: all) {
            guard let range = Range(match.range, in: text) else { continue }
            let raw = String(text[range])
            let link = trailing.stringByReplacingMatches(
                in: raw, range: NSRange(raw.startIndex..., in: raw), withTemplate: ""
            )
            let whole = NSRange(link.startIndex..., in: link)
            guard let found = host.firstMatch(in: link, range: whole),
                  let hostRange = Range(found.range(at: 1), in: link),
                  link[hostRange].contains(".")
            else { continue }
            if !links.contains(link) {
                links.append(link)
            }
        }
        return links
    }

    /// The links that get a card (`previewLinks`): a user's first few; none
    /// for a reply citing more than a few, which is a list of sources.
    static func previewLinks(in text: String, isUser: Bool) -> [String] {
        let found = links(in: text)
        if !isUser, found.count > maxCards {
            return []
        }
        return Array(found.prefix(maxCards))
    }
}

/// Fetches previews from the Worker, once per link while the app runs
/// (web: lib/link-preview.ts). The Worker caches them too.
@MainActor
final class LinkPreviewLoader {
    static let shared = LinkPreviewLoader()

    /// The signed-in bearer token; RootView sets it.
    var token: () -> String? = { nil }

    private var cache: [String: Task<LinkPreview?, Never>] = [:]

    func preview(for link: String) async -> LinkPreview? {
        if let pending = cache[link] {
            return await pending.value
        }
        let task = Task { await fetch(link) }
        cache[link] = task
        return await task.value
    }

    private func fetch(_ link: String) async -> LinkPreview? {
        var parts = URLComponents(
            url: Config.url("chat/link-preview"), resolvingAgainstBaseURL: false
        )
        parts?.queryItems = [URLQueryItem(name: "url", value: link)]
        guard let url = parts?.url else { return nil }
        var request = URLRequest(url: url)
        if let token = token() {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            // 204: the page has nothing worth a card.
            guard (response as? HTTPURLResponse)?.statusCode == 200 else { return nil }
            return try JSONDecoder().decode(LinkPreview.self, from: data)
        } catch {
            // Offline or the site failed: try again next time it is shown.
            cache[link] = nil
            return nil
        }
    }
}
