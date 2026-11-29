import type { Context } from "@/context";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

export async function captureAriaSnapshot(
  context: Context,
  status = ""
): Promise<CallToolResult> {
  const url = await context.sendSocketMessage("getUrl", undefined);
  const title = await context.sendSocketMessage("getTitle", undefined);
  const snapshot = await context.sendSocketMessage("browser_snapshot", {});
  return {
    content: [
      {
        type: "text",
        text: `${status ? `${status}\n` : ""}
- Page URL: ${url}
- Page Title: ${title}
- Page Snapshot
\`\`\`yaml
${snapshot}
\`\`\`
`
      }
    ]
  };
}
