import Foundation

enum MarkdownBlock: Equatable {
    case paragraph(String)
    case heading(level: Int, text: String)
    case code(language: String?, text: String)
    case bullets([String])
    case numbered([String])
    case quote(String)
    case table(header: [String], rows: [[String]])
    case rule
    case image(alt: String, url: String)
}

/// A small block-level Markdown reader for assistant replies. Inline syntax
/// (bold, links, `code`) is left to `AttributedString`; this only splits the
/// text into the blocks SwiftUI has to lay out itself. It tolerates a
/// half-streamed reply: an unclosed code fence runs to the end.
enum MarkdownParser {
    static func parse(_ source: String) -> [MarkdownBlock] {
        var blocks: [MarkdownBlock] = []
        var paragraph: [String] = []
        var bullets: [String] = []
        var numbered: [String] = []
        var quote: [String] = []

        func flush() {
            if !paragraph.isEmpty {
                blocks += withImages(paragraph.joined(separator: "\n"))
            }
            if !bullets.isEmpty {
                blocks.append(.bullets(bullets))
            }
            if !numbered.isEmpty {
                blocks.append(.numbered(numbered))
            }
            if !quote.isEmpty {
                blocks.append(.quote(quote.joined(separator: "\n")))
            }
            paragraph = []
            bullets = []
            numbered = []
            quote = []
        }

        var lines = source.components(separatedBy: "\n")[...]
        while let line = lines.popFirst() {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if trimmed.hasPrefix("```") {
                flush()
                let language = String(trimmed.dropFirst(3)).trimmingCharacters(in: .whitespaces)
                var code: [String] = []
                while let next = lines.popFirst() {
                    if next.trimmingCharacters(in: .whitespaces).hasPrefix("```") {
                        break
                    }
                    code.append(next)
                }
                blocks.append(.code(
                    language: language.isEmpty ? nil : language,
                    text: code.joined(separator: "\n")
                ))
            } else if trimmed.isEmpty {
                flush()
            } else if let level = headingLevel(trimmed) {
                flush()
                blocks.append(.heading(
                    level: level,
                    text: String(trimmed.drop(while: { $0 == "#" }).dropFirst())
                ))
            } else if let header = tableCells(trimmed),
                      let next = lines.first,
                      isTableDelimiter(next.trimmingCharacters(in: .whitespaces))
            {
                flush()
                lines.removeFirst()
                var rows: [[String]] = []
                while let row = lines.first,
                      let cells = tableCells(row.trimmingCharacters(in: .whitespaces))
                {
                    lines.removeFirst()
                    rows.append(cells)
                }
                blocks.append(.table(header: header, rows: rows))
            } else if ["---", "***", "___"].contains(trimmed) {
                flush()
                blocks.append(.rule)
            } else if let item = bulletItem(trimmed) {
                if bullets.isEmpty {
                    flush()
                }
                bullets.append(item)
            } else if let item = numberedItem(trimmed) {
                if numbered.isEmpty {
                    flush()
                }
                numbered.append(item)
            } else if trimmed.hasPrefix(">") {
                if quote.isEmpty {
                    flush()
                }
                quote.append(String(trimmed.dropFirst()).trimmingCharacters(in: .whitespaces))
            } else {
                if !bullets.isEmpty || !numbered.isEmpty || !quote.isEmpty {
                    flush()
                }
                paragraph.append(trimmed)
            }
        }
        flush()
        return blocks
    }

    private static func headingLevel(_ line: String) -> Int? {
        let hashes = line.prefix { $0 == "#" }.count
        guard (1 ... 6).contains(hashes), line.dropFirst(hashes).first == " " else { return nil }
        return hashes
    }

    /// Splits a `| a | b |` row into cells; nil when the line is not a row.
    private static func tableCells(_ line: String) -> [String]? {
        guard line.contains("|") else { return nil }
        var body = Substring(line)
        if body.hasPrefix("|") {
            body = body.dropFirst()
        }
        if body.hasSuffix("|"), !body.hasSuffix("\\|") {
            body = body.dropLast()
        }
        // Escaped pipes stay inside their cell.
        let marker = "\u{0}"
        return body.replacingOccurrences(of: "\\|", with: marker)
            .components(separatedBy: "|")
            .map {
                $0.replacingOccurrences(of: marker, with: "|")
                    .trimmingCharacters(in: .whitespaces)
            }
    }

    private static func isTableDelimiter(_ line: String) -> Bool {
        guard let cells = tableCells(line) else { return false }
        return cells.allSatisfy { cell in
            let dashes = cell.trimmingCharacters(in: CharacterSet(charactersIn: ":"))
            return !dashes.isEmpty && dashes.allSatisfy { $0 == "-" }
        }
    }

    /// `![alt](url)` or `![alt](url "title")`; the URL may be in `<…>`.
    private static let imagePattern = try? NSRegularExpression(
        pattern: #"!\[([^\]]*)\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"]*")?\s*\)"#
    )

    /// Splits a paragraph around its images, so an image in mid-sentence gets
    /// its own row between the text before and after it, as on the web where
    /// Streamdown wraps each image in a block. `AttributedString` can't hold
    /// an image inline.
    static func withImages(_ text: String) -> [MarkdownBlock] {
        guard let pattern = imagePattern else { return [.paragraph(text)] }
        let ns = text as NSString
        var blocks: [MarkdownBlock] = []
        var cursor = 0
        func addText(upTo end: Int) {
            let piece = ns.substring(with: NSRange(location: cursor, length: end - cursor))
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if !piece.isEmpty {
                blocks.append(.paragraph(piece))
            }
        }
        for match in pattern.matches(in: text, range: NSRange(location: 0, length: ns.length)) {
            addText(upTo: match.range.location)
            blocks.append(.image(
                alt: ns.substring(with: match.range(at: 1)),
                url: ns.substring(with: match.range(at: 2))
            ))
            cursor = match.range.location + match.range.length
        }
        addText(upTo: ns.length)
        return blocks
    }

    private static func bulletItem(_ line: String) -> String? {
        for marker in ["- ", "* ", "+ "] where line.hasPrefix(marker) {
            return String(line.dropFirst(2))
        }
        return nil
    }

    private static func numberedItem(_ line: String) -> String? {
        let digits = line.prefix { $0.isNumber }
        guard !digits.isEmpty, line.dropFirst(digits.count).hasPrefix(". ") else { return nil }
        return String(line.dropFirst(digits.count + 2))
    }
}
