import Foundation

/// What the user typed in each chat but hasn't sent, so switching chats or
/// relaunching loses nothing. Tagged with the user so another account never
/// sees it. Mirrors `lib/drafts.ts`.
enum DraftStore {
    private static let prefix = "draft:"
    /// Drafts beyond this many are dropped, oldest first.
    private static let limit = 50

    private static func key(_ userID: String, _ chatID: String) -> String {
        "\(prefix)\(userID):\(chatID)"
    }

    static func load(userID: String, chatID: String) -> String {
        UserDefaults.standard.string(forKey: key(userID, chatID)) ?? ""
    }

    /// Saves the draft, or forgets it once it's empty (sent or cleared).
    static func save(_ text: String, userID: String, chatID: String) {
        let defaults = UserDefaults.standard
        if text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            defaults.removeObject(forKey: key(userID, chatID))
            return
        }
        defaults.set(text, forKey: key(userID, chatID))
        let keys = defaults.dictionaryRepresentation().keys.filter { $0.hasPrefix(prefix) }
        for stale in keys.sorted().prefix(max(0, keys.count - limit)) {
            defaults.removeObject(forKey: stale)
        }
    }
}
