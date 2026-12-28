import Foundation

/// Whether the Runlet browser extension is linked (BrowserLinkStatus in
/// @runlet/shared browser-link.ts), so chats can use the user's browser.
struct BrowserLinkStatus: Decodable, Equatable {
    let connected: Bool
    let name: String?
    let version: String?
}

/// Loaded on every (re)connect, then kept current by the server's `browser`
/// events. Mirrors use-browser-status.ts.
extension ChatStore {
    func loadBrowser() {
        Task {
            // A server from before the browser link; the indicator stays hidden.
            browser = try? await socket.call("getBrowserStatus", [])
                .decoded(as: BrowserLinkStatus.self)
        }
    }

    func handleBrowser(_ frame: JSONValue) {
        if let status = frame["status"].flatMap({ try? $0.decoded(as: BrowserLinkStatus.self) }) {
            browser = status
        }
    }
}
