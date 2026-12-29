import SwiftUI

/// Where the sandbox starts every command (apps/server/src/tools/sandbox.ts).
private let sandboxDir = "/workspace"

/// What a tool call did, shown under its chip when opened: for a shell
/// command the folder it ran in, the command and its output, as a terminal
/// would; for file tools the path and content; for anything else the
/// arguments and result. Mirrors tool-detail.tsx.
struct ToolDetailView: View {
    let call: ToolCall

    var body: some View {
        VStack(alignment: .leading, spacing: Space.sm) {
            content
            if let error = call.errorText, !error.isEmpty {
                block(Text(verbatim: error).foregroundStyle(Color.danger))
            }
        }
        .font(.caption)
        .padding(Space.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: Radius.md).strokeBorder(Color(.systemGray4), lineWidth: 1))
    }

    @ViewBuilder private var content: some View {
        switch call.name {
        case "runCommand":
            command
        case "writeSandboxFile":
            location(sandboxPath(call.input?["path"]?.string ?? ""))
            textBlock(call.input?["content"]?.string ?? "")
        case "readSandboxFile":
            location(sandboxPath(call.input?["path"]?.string ?? ""))
            textBlock(call.isDone ? text(call.output) : "")
        default:
            textBlock(text(call.input), label: "Input")
            textBlock(call.isDone ? text(call.output) : "", label: "Result")
        }
    }

    @ViewBuilder private var command: some View {
        location(sandboxDir)
        block(Text("$ ").foregroundStyle(.tint) + Text(verbatim: call.input?["command"]?.string ?? ""))
        if call.isDone {
            let stdout = call.output?["stdout"]?.string ?? ""
            let stderr = call.output?["stderr"]?.string ?? ""
            if stdout.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
               stderr.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                block(Text("(no output)").foregroundStyle(Color.muted))
            } else {
                block(Text(verbatim: stdout) + Text(verbatim: stderr).foregroundStyle(Color.danger))
            }
        }
        if let code = call.exitCode {
            Text(verbatim: "exit \(code)")
                .foregroundStyle(code == 0 ? Color.ok : Color.danger)
                .monospacedDigit()
                .frame(maxWidth: .infinity, alignment: .trailing)
        }
        if call.isRunning {
            Text("Running…").foregroundStyle(Color.muted)
        }
    }

    private func location(_ path: String) -> some View {
        Text(verbatim: path)
            .font(.caption.monospaced())
            .foregroundStyle(Color.muted)
    }

    @ViewBuilder private func textBlock(_ body: String, label: String? = nil) -> some View {
        if !body.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            if let label {
                Text(label).foregroundStyle(Color.muted)
            }
            block(Text(verbatim: body))
        }
    }

    /// Output in a scrollable well, capped like the web's 320px.
    private func block(_ text: Text) -> some View {
        ScrollView {
            text
                .font(.caption.monospaced())
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, Space.md)
                .padding(.vertical, Space.sm)
        }
        .frame(maxHeight: 320)
        .fixedSize(horizontal: false, vertical: true)
        .background(Color(.systemBackground), in: RoundedRectangle(cornerRadius: Radius.sm))
    }

    /// A sandbox path as the shell sees it: relative ones resolve in /workspace.
    private func sandboxPath(_ path: String) -> String {
        path.hasPrefix("/") ? path : "\(sandboxDir)/\(path)"
    }

    private func text(_ value: JSONValue?) -> String {
        switch value {
        case nil, .null?: ""
        case let .string(text)?: text
        case let value?: prettyJSON(value)
        }
    }

    private func prettyJSON(_ value: JSONValue) -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        guard let data = try? encoder.encode(value) else { return "" }
        return String(decoding: data, as: UTF8.self)
    }
}
