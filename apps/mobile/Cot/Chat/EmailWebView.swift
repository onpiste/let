import SwiftUI
import WebKit

/// An email's page from the server, as tall as its content. A link in mail
/// from an unknown sender shows its real address before it opens. Mirrors
/// email-frame.tsx.
struct EmailPageView: View {
    let html: String
    let trusted: Bool
    @State private var height: CGFloat = 1
    @State private var link: URL?
    @Environment(\.openURL) private var openURL

    var body: some View {
        EmailWebView(html: html, height: $height) { url in
            if trusted {
                openURL(url)
            } else {
                link = url
            }
        }
        .frame(height: height)
        .clipShape(RoundedRectangle(cornerRadius: Radius.md))
        .alert(
            "Unknown sender. Open this link?",
            isPresented: Binding(get: { link != nil }, set: { if !$0 { link = nil } }),
            presenting: link
        ) { url in
            Button("Open") { openURL(url) }
            Button("Cancel", role: .cancel) {}
        } message: { url in
            Text(verbatim: url.absoluteString)
        }
    }
}

/// The web view itself: no scripts, a non-persistent data store and no base
/// URL, so the email shares nothing with Cot. The document's own content
/// policy limits what it loads.
private struct EmailWebView: UIViewRepresentable {
    let html: String
    @Binding var height: CGFloat
    let onLink: (URL) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.defaultWebpagePreferences.allowsContentJavaScript = false
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = context.coordinator
        // The page around it scrolls; only a wide email scrolls sideways.
        view.scrollView.bounces = false
        view.scrollView.showsVerticalScrollIndicator = false
        // Emails are designed on white, in dark mode too.
        view.backgroundColor = .white
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.onLink = onLink
        context.coordinator.onHeight = { height = $0 }
        // Reloading on every SwiftUI update would flash the email.
        guard context.coordinator.loaded != html else { return }
        context.coordinator.loaded = html
        view.loadHTMLString(html, baseURL: nil)
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate {
        var loaded: String?
        var onLink: (URL) -> Void = { _ in }
        var onHeight: (CGFloat) -> Void = { _ in }

        /// Runs once the images are in too. The app may still evaluate
        /// script; `allowsContentJavaScript` only stops the email's own.
        func webView(_ view: WKWebView, didFinish _: WKNavigation!) {
            Task {
                let result = try? await view.evaluateJavaScript("document.body.offsetHeight")
                if let height = result as? Double {
                    onHeight(max(1, height))
                }
            }
        }

        /// Only the email itself loads here; links go to `onLink`.
        func webView(
            _: WKWebView,
            decidePolicyFor action: WKNavigationAction
        ) async -> WKNavigationActionPolicy {
            guard action.navigationType == .linkActivated else {
                return action.request.url?.absoluteString == "about:blank" ? .allow : .cancel
            }
            if let url = action.request.url {
                onLink(url)
            }
            return .cancel
        }
    }
}
