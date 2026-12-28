import SwiftUI
import WebKit

/// An artifact's content, mirroring artifact-frame.tsx. Markdown is rendered
/// like a reply; HTML and SVG run in `ArtifactWebView`.
struct ArtifactBody: View {
    let artifact: Artifact

    var body: some View {
        if artifact.kind == .markdown {
            ScrollView {
                MarkdownView(source: artifact.content)
                    .padding(.horizontal, Space.lg)
                    .padding(.vertical, Space.sm)
            }
        } else {
            ArtifactWebView(artifact: artifact)
        }
    }
}

/// An HTML or SVG artifact in a web view walled off from the app: its data
/// store is non-persistent and it is loaded with no base URL, so the page
/// shares no cookies, storage or origin with Runlet (the web client's iframe
/// sandbox does the same).
struct ArtifactWebView: UIViewRepresentable {
    let artifact: Artifact

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = context.coordinator
        view.backgroundColor = .white
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        let page = artifact.document
        // Reloading on every SwiftUI update would reset the page's state.
        guard context.coordinator.loaded != page else { return }
        context.coordinator.loaded = page
        view.loadHTMLString(page, baseURL: nil)
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate {
        var loaded: String?

        /// A tapped link opens in Safari rather than replacing the artifact.
        func webView(
            _: WKWebView,
            decidePolicyFor action: WKNavigationAction
        ) async -> WKNavigationActionPolicy {
            guard action.navigationType == .linkActivated, let url = action.request.url else {
                return .allow
            }
            await UIApplication.shared.open(url)
            return .cancel
        }
    }
}
