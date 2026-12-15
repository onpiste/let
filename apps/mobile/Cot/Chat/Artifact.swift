import Foundation

/// A page, picture or document the assistant made, read from a
/// `createArtifact` call's input. Mirrors packages/shared/src/artifacts.ts:
/// the same kinds, limits, page and file name.
struct Artifact: Equatable, Sendable {
    enum Kind: String, Sendable {
        case html, svg, markdown

        var label: String {
            switch self {
            case .html: return "Page"
            case .svg: return "Image"
            case .markdown: return "Document"
            }
        }

        var fileExtension: String {
            switch self {
            case .html: return "html"
            case .svg: return "svg"
            case .markdown: return "md"
            }
        }
    }

    static let tool = "createArtifact"
    static let titleLimit = 100
    static let contentLimit = 200_000

    let title: String
    let kind: Kind
    let content: String

    /// nil while the input is still streaming in, or if it is malformed.
    init?(input: JSONValue?) {
        let title = (input?["title"]?.string ?? "")
            .split(whereSeparator: \.isWhitespace)
            .joined(separator: " ")
        // JavaScript string lengths count UTF-16 units, as the server does.
        guard !title.isEmpty, title.utf16.count <= Self.titleLimit,
              let kind = input?["kind"]?.string.flatMap(Kind.init(rawValue:)),
              let content = input?["content"]?.string,
              !content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              content.utf16.count <= Self.contentLimit
        else { return nil }
        self.title = title
        self.kind = kind
        self.content = content
    }

    /// The page a web view shows: HTML as written, an SVG centred on white.
    var document: String {
        guard kind == .svg else { return content }
        return "<!doctype html><html><head><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
            + "<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#fff}"
            + "svg{max-width:100%;max-height:100%;height:auto}</style></head><body>\(content)</body></html>"
    }

    /// A file name for saving it, from its title.
    var fileName: String {
        var slug = ""
        for scalar in title.lowercased().unicodeScalars {
            if CharacterSet.letters.contains(scalar) || CharacterSet.decimalDigits.contains(scalar) {
                slug.unicodeScalars.append(scalar)
            } else if !slug.isEmpty, !slug.hasSuffix("-") {
                slug.append("-")
            }
        }
        while slug.hasSuffix("-") {
            slug.removeLast()
        }
        let base = String(slug.prefix(60))
        return "\(base.isEmpty ? "artifact" : base).\(kind.fileExtension)"
    }
}

/// Every version of one artifact, oldest first, and which one this is.
struct ArtifactHistory: Equatable {
    let versions: [Artifact]
    let index: Int
}

extension Artifact {
    /// The artifacts in a chat by tool call id, each with its versions:
    /// calls with the same title (in any case) are versions of one artifact.
    /// Failed calls and ones still streaming in are left out. Mirrors
    /// `artifactHistory` in artifacts.ts.
    static func history(in messages: [ChatMessage]) -> [String: ArtifactHistory] {
        var order: [String] = []
        var byTitle: [String: [(id: String, artifact: Artifact)]] = [:]
        for message in messages {
            for part in message.parts where part["type"]?.string == "tool-\(tool)" {
                guard part["state"]?.string != "output-error",
                      let id = part["toolCallId"]?.string,
                      let artifact = Artifact(input: part["input"])
                else { continue }
                let key = artifact.title.lowercased()
                if byTitle[key] == nil {
                    order.append(key)
                }
                byTitle[key, default: []].append((id, artifact))
            }
        }
        var history: [String: ArtifactHistory] = [:]
        for key in order {
            let list = byTitle[key] ?? []
            let versions = list.map(\.artifact)
            for (index, entry) in list.enumerated() {
                history[entry.id] = ArtifactHistory(versions: versions, index: index)
            }
        }
        return history
    }
}
