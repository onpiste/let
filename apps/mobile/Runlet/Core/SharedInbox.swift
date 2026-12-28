import Foundation

/// What someone shared to Runlet from another app's share sheet, on its way from
/// the share extension (`Share/`) to the app. The extension can't hold the
/// chat socket, so it saves the text and files in the App Group container and
/// opens the app, which sends them as a new chat's first message
/// (`ChatStore+Share.swift`). Compiled into both targets, so Foundation only.
enum SharedInbox {
    struct Share: Codable, Equatable {
        struct File: Codable, Equatable {
            var name: String
            /// Photos are re-encoded as JPEG by the app; anything else goes
            /// through `Attachment.make`, which picks text, image or PDF.
            var isPhoto: Bool
            /// The file beside `share.json` holding its bytes.
            var path: String
        }

        var text: String
        var files: [File]
    }

    /// A share with its files' bytes, as the app takes it.
    struct Taken {
        var text: String
        var files: [(file: Share.File, data: Data)]
    }

    private static let manifest = "share.json"

    /// `RunletAppGroup` in both targets' Info.plist (project.yml).
    static var root: URL? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "RunletAppGroup") as? String,
              !group.isEmpty
        else { return nil }
        return FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: group)?
            .appendingPathComponent("Shared", isDirectory: true)
    }

    /// The app's own scheme (that of `RunletRedirectURI`), host `share`.
    static var openURL: URL? {
        let redirect = Bundle.main.object(forInfoDictionaryKey: "RunletRedirectURI") as? String
        let scheme = redirect.flatMap { URL(string: $0)?.scheme } ?? "cot"
        return URL(string: "\(scheme)://share")
    }

    static func isOpenURL(_ url: URL) -> Bool {
        url.host == "share"
    }

    /// Saves one share in a folder of its own, named so folders sort oldest first.
    static func save(text: String, files: [(name: String, isPhoto: Bool, data: Data)], in root: URL) throws {
        let millis = Int(Date().timeIntervalSince1970 * 1000)
        // 13 digits until the year 2286, so names sort by time.
        let folder = root.appendingPathComponent("\(millis)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        var entries: [Share.File] = []
        for (index, file) in files.enumerated() {
            let path = "file-\(index)"
            try file.data.write(to: folder.appendingPathComponent(path))
            entries.append(Share.File(name: file.name, isPhoto: file.isPhoto, path: path))
        }
        // Written last: a folder without it is a save still in progress.
        let json = try JSONEncoder().encode(Share(text: text, files: entries))
        try json.write(to: folder.appendingPathComponent(manifest), options: .atomic)
    }

    static func hasPending(in root: URL) -> Bool {
        !folders(in: root).isEmpty
    }

    /// Every finished share, oldest first, removed from the inbox as it is read.
    static func takeAll(from root: URL) -> [Taken] {
        folders(in: root).compactMap { folder in
            defer { try? FileManager.default.removeItem(at: folder) }
            guard let json = try? Data(contentsOf: folder.appendingPathComponent(manifest)),
                  let share = try? JSONDecoder().decode(Share.self, from: json)
            else { return nil }
            let files: [(file: Share.File, data: Data)] = share.files.compactMap { file in
                guard let data = try? Data(contentsOf: folder.appendingPathComponent(file.path))
                else { return nil }
                return (file: file, data: data)
            }
            return Taken(text: share.text, files: files)
        }
    }

    private static func folders(in root: URL) -> [URL] {
        let names = (try? FileManager.default.contentsOfDirectory(atPath: root.path)) ?? []
        return names.sorted()
            .map { root.appendingPathComponent($0, isDirectory: true) }
            .filter { FileManager.default.fileExists(atPath: $0.appendingPathComponent(manifest).path) }
    }

    /// The message text: what the user wrote, then any shared text or links
    /// it doesn't already contain (the share sheet often pre-fills the box
    /// with the shared text, or a page's title).
    static func message(note: String, shared: [String]) -> String {
        var parts = [note.trimmingCharacters(in: .whitespacesAndNewlines)]
        for item in shared {
            let trimmed = item.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty, !parts.contains(where: { $0.contains(trimmed) }) {
                parts.append(trimmed)
            }
        }
        return parts.filter { !$0.isEmpty }.joined(separator: "\n\n")
    }
}
