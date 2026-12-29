import SwiftUI

/// An assistant reply rendered from Markdown with native text.
struct MarkdownView: View {
    let source: String

    var body: some View {
        VStack(alignment: .leading, spacing: Space.block) {
            ForEach(Array(MarkdownParser.parse(source).enumerated()), id: \.offset) { _, block in
                view(for: block)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder
    private func view(for block: MarkdownBlock) -> some View {
        switch block {
        case let .paragraph(text):
            Text(inline(text))
        case let .heading(level, text):
            Text(inline(text))
                .font(level == 1 ? .title2.bold() : level == 2 ? .title3.bold() : .headline)
                .padding(.top, Space.xs)
        case let .code(language, text):
            CodeBlockView(language: language, text: text)
        case let .bullets(items):
            list(items) { _ in "•" }
        case let .numbered(items):
            list(items) { "\($0 + 1)." }
        case let .quote(text):
            Text(inline(text))
                .foregroundStyle(Color.muted)
                .padding(.leading, Space.md)
                .overlay(alignment: .leading) {
                    Rectangle().fill(Color(.separator)).frame(width: 3)
                }
        case let .table(header, rows):
            table(header: header, rows: rows)
        case .rule:
            Divider()
        case let .image(alt, url):
            MarkdownImage(alt: alt, url: url)
        }
    }

    private func table(header: [String], rows: [[String]]) -> some View {
        let columns = header.count
        return ScrollView(.horizontal, showsIndicators: false) {
            Grid(alignment: .leading, horizontalSpacing: Space.lg, verticalSpacing: Space.sm) {
                GridRow {
                    ForEach(0 ..< columns, id: \.self) { column in
                        Text(inline(header[column])).bold()
                    }
                }
                Divider().gridCellUnsizedAxes(.horizontal)
                ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                    GridRow {
                        ForEach(0 ..< columns, id: \.self) { column in
                            // Ragged rows are padded or trimmed to the header width.
                            Text(inline(column < row.count ? row[column] : ""))
                        }
                    }
                }
            }
            .padding(Space.md)
        }
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: Radius.md))
    }

    private func list(_ items: [String], marker: @escaping (Int) -> String) -> some View {
        VStack(alignment: .leading, spacing: Space.xs) {
            ForEach(Array(items.enumerated()), id: \.offset) { index, item in
                HStack(alignment: .firstTextBaseline, spacing: Space.sm) {
                    Text(marker(index)).foregroundStyle(Color.muted)
                    Text(inline(item))
                }
            }
        }
    }

    private func inline(_ text: String) -> AttributedString {
        let options = AttributedString.MarkdownParsingOptions(
            interpretedSyntax: .inlineOnlyPreservingWhitespace
        )
        return (try? AttributedString(markdown: text, options: options)) ?? AttributedString(text)
    }
}
