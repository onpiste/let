import type { SlashCommand } from "./host";

/** The command being typed (`/na`), or null once there's a space or none. */
export function slashQuery(value: string) {
  const match = /^\/(\S*)$/.exec(value);
  return match ? (match[1] ?? "").toLowerCase() : null;
}

/** Commands for the menu: names starting with the query, then the rest. */
export function matchCommands(commands: SlashCommand[], query: string) {
  const starts = commands.filter((c) => c.name.startsWith(query));
  const contains = commands.filter(
    (c) =>
      !c.name.startsWith(query) &&
      (c.name.includes(query) || c.description.toLowerCase().includes(query))
  );
  return [...starts, ...contains];
}

/** A typed `/name text` that names a command, or null. */
export function parseSlash(text: string, commands: SlashCommand[]) {
  const match = /^\/(\S+)(?:\s+([\s\S]*))?$/.exec(text.trim());
  const name = match?.[1]?.toLowerCase();
  const command = commands.find((c) => c.name === name);
  return command ? { command, input: match?.[2]?.trim() ?? "" } : null;
}
