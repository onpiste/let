import Foundation

/// How much of the chat is on screen. The list isn't lazy (ChatView.swift), so
/// a long chat laid out whole kept the screen black at launch: only its newest
/// messages show, and the rest when asked for or when something points there.
extension ChatStore {
    /// Messages shown at first, and added by each "Show earlier messages".
    static let window = 20

    /// The messages left out at the top. Never so many that fewer than a
    /// window show, e.g. after an edit cut the chat short.
    var hiddenCount: Int {
        min(hiddenFront, max(0, messages.count - Self.window))
    }

    /// Starts a chat just loaded on its newest messages.
    func showNewest() {
        hiddenFront = max(0, messages.count - Self.window)
    }

    func showEarlier() {
        hiddenFront = max(0, hiddenCount - Self.window)
    }

    /// Makes sure a message can be scrolled to (a find, a quote, an alert).
    func reveal(_ messageID: String) {
        guard let index = messages.firstIndex(where: { $0.id == messageID }),
              index < hiddenCount
        else { return }
        hiddenFront = index
    }
}
