import SafariServices
import UIKit

/// Opens web pages over the app, so a tap made by mistake costs one "Done"
/// instead of a trip to Safari and back. The web app's counterpart is a new
/// tab.
@MainActor
enum InAppBrowser {
    static func open(_ address: String) {
        guard let url = URL(string: address) else { return }
        // SFSafariViewController throws on anything but http(s).
        guard ["http", "https"].contains(url.scheme?.lowercased()), let top = topController else {
            UIApplication.shared.open(url)
            return
        }
        // A double tap must not stack two pages.
        guard !(top is SFSafariViewController) else { return }
        top.present(SFSafariViewController(url: url), animated: true)
    }

    /// What is on screen: the window's root, or the last sheet above it.
    private static var topController: UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
        var top = scene?.keyWindow?.rootViewController
        while let next = top?.presentedViewController, !next.isBeingDismissed {
            top = next
        }
        return top
    }
}
