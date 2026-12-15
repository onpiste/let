/**
 * What a tool call did, shown under its chip when opened: for a shell
 * command the folder it ran in, the command and its output, as a terminal
 * would; for file tools the path and content; for anything else the
 * arguments and result. Mirrors ToolDetailView.swift.
 */

/** Where the sandbox starts every command (apps/server/src/tools/sandbox.ts). */
const SANDBOX_DIR = "/workspace";

export interface ToolView {
  name: string;
  input: Record<string, unknown> | undefined;
  output: unknown;
  errorText: string | undefined;
  running: boolean;
}

interface CommandOutput {
  exitCode: number;
  stdout: string;
  stderr: string;
}

/** The sandbox's `CommandResult`, if `output` is one. */
export function commandOutput(output: unknown): CommandOutput | undefined {
  if (typeof output !== "object" || output === null) return undefined;
  const { exitCode, stdout, stderr } = output as Record<string, unknown>;
  if (typeof exitCode !== "number") return undefined;
  return {
    exitCode,
    stdout: typeof stdout === "string" ? stdout : "",
    stderr: typeof stderr === "string" ? stderr : ""
  };
}

function text(value: unknown) {
  if (value === undefined) return "";
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

function str(value: unknown) {
  return typeof value === "string" ? value : "";
}

/** A sandbox path as the shell sees it: relative ones resolve in /workspace. */
function sandboxPath(path: string) {
  return path.startsWith("/") ? path : `${SANDBOX_DIR}/${path}`;
}

function Block({ label, body }: { label?: string; body: string }) {
  if (!body.trim()) return null;
  return (
    <>
      {label && <div className="tool-detail-label">{label}</div>}
      <pre className="tool-detail-pre">{body}</pre>
    </>
  );
}

function Command({ view }: { view: ToolView }) {
  const result = commandOutput(view.output);
  const empty = result && !result.stdout.trim() && !result.stderr.trim();
  return (
    <>
      <div className="tool-detail-where">{SANDBOX_DIR}</div>
      <pre className="tool-detail-pre tool-detail-cmd">
        <span className="tool-detail-prompt">$ </span>
        {str(view.input?.command)}
      </pre>
      {result && (
        <pre className="tool-detail-pre">
          {result.stdout}
          {result.stderr && (
            <span className="tool-detail-stderr">{result.stderr}</span>
          )}
          {empty && <span className="muted">(no output)</span>}
        </pre>
      )}
      {result && (
        <div
          className={`tool-detail-exit ${result.exitCode === 0 ? "ok" : "bad"}`}
        >
          exit {result.exitCode}
        </div>
      )}
      {view.running && <div className="tool-detail-label">Running…</div>}
    </>
  );
}

function Body({ view }: { view: ToolView }) {
  switch (view.name) {
    case "runCommand":
      return <Command view={view} />;
    case "writeSandboxFile":
      return (
        <>
          <div className="tool-detail-where">
            {sandboxPath(str(view.input?.path))}
          </div>
          <Block body={str(view.input?.content)} />
        </>
      );
    case "readSandboxFile":
      return (
        <>
          <div className="tool-detail-where">
            {sandboxPath(str(view.input?.path))}
          </div>
          <Block body={text(view.output)} />
        </>
      );
    default:
      return (
        <>
          <Block label="Input" body={text(view.input)} />
          <Block label="Result" body={text(view.output)} />
        </>
      );
  }
}

export function ToolDetail({ view }: { view: ToolView }) {
  return (
    <div className="tool-detail">
      <Body view={view} />
      {view.errorText && (
        <pre className="tool-detail-pre tool-detail-stderr">
          {view.errorText}
        </pre>
      )}
    </div>
  );
}
