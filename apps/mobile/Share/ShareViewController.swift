import Social
import UIKit
import UniformTypeIdentifiers

/// Runlet in the system share sheet: a box for a question about what is shared,
/// then Send. The text, links, photos and files go into the App Group
/// (`SharedInbox`) and the app opens, which sends them as a new chat's first
/// message (`ChatStore+Share.swift`). If iOS won't open the app from here,
/// they wait there and go the next time Runlet comes to the front.
final class ShareViewController: SLComposeServiceViewController {
    /// Images and files at most, so a huge video can't fill the container;
    /// the app enforces the real per-message limit.
    private static let maxFileBytes = 20_000_000

    override func viewDidLoad() {
        super.viewDidLoad()
        placeholder = "Ask Runlet about this…"
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        navigationController?.navigationBar.topItem?.rightBarButtonItem?.title = "Send"
    }

    override func isContentValid() -> Bool {
        true
    }

    override func configurationItems() -> [Any]! {
        []
    }

    override func didSelectPost() {
        let note = contentText ?? ""
        let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
        Task { @MainActor in
            await save(note: note, providers: items.flatMap { $0.attachments ?? [] })
            if let url = SharedInbox.openURL {
                openApp(url)
            }
            extensionContext?.completeRequest(returningItems: nil)
        }
    }

    private func save(note: String, providers: [NSItemProvider]) async {
        var texts: [String] = []
        var files: [(name: String, isPhoto: Bool, data: Data)] = []
        for provider in providers {
            if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
                if let data = await Self.data(provider, .image) {
                    files.append((name: provider.suggestedName ?? "photo.jpg", isPhoto: true, data: data))
                }
            } else if provider.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier) {
                if let file = await Self.file(provider) {
                    files.append((name: file.name, isPhoto: false, data: file.data))
                }
            } else if provider.hasItemConformingToTypeIdentifier(UTType.pdf.identifier) {
                if let data = await Self.data(provider, .pdf) {
                    let name = provider.suggestedName.map { "\($0).pdf" } ?? "document.pdf"
                    files.append((name: name, isPhoto: false, data: data))
                }
            } else if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                if let text = await Self.text(provider, .url) {
                    texts.append(text)
                }
            } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier),
                      let text = await Self.text(provider, .plainText) {
                texts.append(text)
            }
        }
        guard let root = SharedInbox.root else { return }
        let message = SharedInbox.message(note: note, shared: texts)
        guard !message.isEmpty || !files.isEmpty else { return }
        try? SharedInbox.save(
            text: message, files: files.filter { $0.data.count <= Self.maxFileBytes }, in: root
        )
    }

    private static func data(_ provider: NSItemProvider, _ type: UTType) async -> Data? {
        await withCheckedContinuation { continuation in
            _ = provider.loadDataRepresentation(forTypeIdentifier: type.identifier) { data, _ in
                continuation.resume(returning: data)
            }
        }
    }

    /// A link as its address, or shared text as is.
    private static func text(_ provider: NSItemProvider, _ type: UTType) async -> String? {
        await withCheckedContinuation { continuation in
            provider.loadItem(forTypeIdentifier: type.identifier, options: nil) { item, _ in
                let text: String? = switch item {
                case let url as URL: url.absoluteString
                case let string as String: string
                case let data as Data: String(decoding: data, as: UTF8.self)
                default: nil
                }
                continuation.resume(returning: text)
            }
        }
    }

    /// A file shared from Files or another app, read while its URL is valid.
    private static func file(_ provider: NSItemProvider) async -> (name: String, data: Data)? {
        await withCheckedContinuation { continuation in
            provider.loadItem(forTypeIdentifier: UTType.fileURL.identifier, options: nil) { item, _ in
                guard let url = item as? URL else {
                    return continuation.resume(returning: nil)
                }
                let scoped = url.startAccessingSecurityScopedResource()
                defer {
                    if scoped {
                        url.stopAccessingSecurityScopedResource()
                    }
                }
                let data = try? Data(contentsOf: url, options: .mappedIfSafe)
                continuation.resume(returning: data.map { (name: url.lastPathComponent, data: $0) })
            }
        }
    }

    /// An extension has no `UIApplication.shared`, but the app object is up
    /// the responder chain; its `open(_:options:completionHandler:)` is
    /// called by selector because the API is marked unavailable here.
    private func openApp(_ url: URL) {
        let selector = NSSelectorFromString("openURL:options:completionHandler:")
        var responder: UIResponder? = self
        while let current = responder {
            if let app = current as? UIApplication, app.responds(to: selector) {
                typealias Open = @convention(c) (AnyObject, Selector, NSURL, NSDictionary, AnyObject?) -> Void
                let open = unsafeBitCast(app.method(for: selector), to: Open.self)
                open(app, selector, url as NSURL, NSDictionary(), nil)
                return
            }
            responder = current.next
        }
    }
}
