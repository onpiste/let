/**
 * The JSON list in a model's reply. Small models wrap it in prose or a code
 * fence, so take what lies between the outer brackets; throws when that
 * isn't a list.
 */
export function jsonList(text: string): unknown[] {
  const from = text.indexOf("[");
  const to = text.lastIndexOf("]");
  try {
    const value: unknown = JSON.parse(text.slice(from, to + 1));
    if (Array.isArray(value)) return value;
  } catch {
    // Reported below, with what the model said instead.
  }
  throw new Error("The model's reply was not a list.");
}
