import { tool, type UIMessage } from "ai";
import { z } from "zod";

import { ASK_USER_LIMITS, ASK_USER_TOOL, askUserInput } from "@runlet/shared";

/**
 * askUser has no `execute`: the turn stops at the call, the chat shows the
 * question as a card, and the client sends the answer back as the tool's
 * output, which continues the turn (see @runlet/shared ask-user.ts).
 */
export function askUserTools() {
  return {
    [ASK_USER_TOOL]: tool({
      description:
        "Ask the user a question and wait for their answer, when you are blocked on a choice only they can make (which option, which account, what scope). Offer 2-4 short options when the likely answers are known; the user can also type their own. Don't ask about what you can sensibly decide or look up yourself, and ask one question at a time.",
      inputSchema: z.object({
        question: z.string().max(ASK_USER_LIMITS.question),
        options: z
          .array(
            z.object({
              label: z.string().max(ASK_USER_LIMITS.label),
              description: z
                .string()
                .max(ASK_USER_LIMITS.description)
                .optional()
                .describe("One line on what picking it means")
            })
          )
          .max(ASK_USER_LIMITS.options)
          .default([]),
        multiSelect: z
          .boolean()
          .default(false)
          .describe("True when the user may pick more than one option")
      })
    })
  };
}

type Part = UIMessage["parts"][number];

/**
 * A question the user never answered (they wrote a new message instead) is
 * kept as the question's text, so the model reads the next message as the
 * reply to it rather than seeing a failed tool call. Null for other parts.
 */
export function unansweredQuestion(part: Part): Part | null {
  if (part.type !== `tool-${ASK_USER_TOOL}`) return null;
  const question = askUserInput("input" in part ? part.input : undefined);
  if (!question) return null;
  const options = question.options.map((o) => `- ${o.label}`).join("\n");
  return {
    type: "text",
    text: options ? `${question.question}\n\n${options}` : question.question
  };
}
