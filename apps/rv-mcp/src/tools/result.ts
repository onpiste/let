import type { CallToolResult } from "@modelcontextprotocol/server";

/** JSON for the model, plus the same object for UI widgets (Apps SDK). */
function json(value: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(value) }],
    structuredContent: value
  };
}

type WithPhotos = { id: string; photos: string[] };

/**
 * A result whose items' photo lists go only to the widget, in `_meta`, which
 * the model never reads. Photo URLs were most of each result, and ChatGPT
 * reads `content` and `structuredContent` both, so they doubled what every
 * call cost the model. Each item keeps one cover `photo` for clients without
 * widgets.
 */
export function cards(
  value: Record<string, unknown>,
  key: string,
  items: WithPhotos[]
): CallToolResult {
  const photos: Record<string, string[]> = {};
  const slim = items.map(({ photos: list, ...item }) => {
    photos[item.id] = list;
    return { ...item, photo: list[0] };
  });
  return { ...json({ ...value, [key]: slim }), _meta: { photos } };
}

/**
 * Failures go back as text so the model can explain or retry. The HTTP
 * response is still a 200, so log them: otherwise Workers Logs can't tell a
 * failed tool call from a good one.
 */
export function failure(tool: string, error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  console.warn(JSON.stringify({ scope: "rv-mcp", tool, error: message }));
  return { isError: true, content: [{ type: "text", text: message }] };
}
