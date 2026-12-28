import type { SlashCommand } from "@runlet/chat/lib/host";

import type { PageAsk } from "./use-page-ask";

/** The panel's own shortcuts; a snippet of the same name doesn't replace one. */
const BUILT_IN = new Set(["summarize", "ask", "askmode", "settings"]);

/**
 * The side panel's `/` shortcuts: the page features, then each enabled
 * snippet as `/name` (its `@name` still works typed in full).
 */
export function slashCommands(ask: PageAsk): SlashCommand[] {
  const snippets = ask.snippets.flatMap((s): SlashCommand[] => {
    const name = s.command.replace(/^[@/]/, "").toLowerCase();
    if (!name || BUILT_IN.has(name)) return [];
    return [
      {
        name,
        description: s.description || "Snippet",
        takesInput: s.prompt.includes("{{userInput}}"),
        run: (input) => ask.runSnippet(s, input)
      }
    ];
  });
  return [
    {
      name: "summarize",
      description: "Summarize this page (add instructions after it)",
      run: (input) => ask.summarize(undefined, input)
    },
    {
      name: "ask",
      description: "Ask one question about this page",
      takesInput: true,
      run: (input) => {
        if (input) ask.askOnce(input);
      }
    },
    {
      name: "askmode",
      description: ask.askMode
        ? "Ask mode is on: turn it off"
        : "Ask mode: answer every message from the page",
      run: () => ask.setAskMode(!ask.askMode)
    },
    ...snippets,
    {
      name: "settings",
      description: "Snippets, site prompts, language and more",
      run: () => void chrome.runtime.openOptionsPage()
    }
  ];
}
