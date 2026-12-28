import { tool } from "ai";
import { z } from "zod";

import { PERSONA_MAX } from "@runlet/shared";

export type PersonaWriter = {
  updatePersona(change: {
    persona?: string;
    instructions?: string;
  }): Promise<string>;
};

/**
 * Lets the user reshape the assistant from the chat. The change lasts into
 * every later system prompt, so it waits for the user's approval: a web page
 * or email must not be able to rewrite who the assistant is.
 */
export function personaTools(writer: PersonaWriter) {
  return {
    updatePersona: tool({
      description:
        "Change your own persona (the opening of your system prompt: who you are) or the user's standing instructions for you, when the user asks for it. Send the whole new text of each field you change; leave a field out to keep it. An empty persona restores the default. Takes effect from the next message.",
      inputSchema: z.object({
        persona: z
          .string()
          .max(PERSONA_MAX)
          .optional()
          .describe(
            'The new persona, written in the second person ("You are …"). {name} stands for your name.'
          ),
        instructions: z
          .string()
          .max(4000)
          .optional()
          .describe("The new standing instructions, replacing the old ones")
      }),
      needsApproval: true,
      execute: async (change) => writer.updatePersona(change)
    })
  };
}
