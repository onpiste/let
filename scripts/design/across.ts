/** Checks that need several files at once: tokens, web buttons, web ↔ iOS. */
import { MIN_TARGET } from "./rules.ts";

/** `rule, path:line, text`, the line left out where there isn't one. */
export type Problem = [rule: string, where: string, text: string];

const CHAT = "packages/chat/src/styles";
const IOS = "apps/mobile/Cot/Chat";
/** The same component on both clients; its radius should be the same. */
const COUNTERPARTS = [
  [".composer-box", `${CHAT}/chat.css`, `${IOS}/ComposerView.swift`],
  [".voice-bar", `${CHAT}/chat.css`, `${IOS}/VoiceBarView.swift`],
  [".bubble-user", `${CHAT}/chat.css`, `${IOS}/MessageRow.swift`],
  [".reply-quote", `${CHAT}/reply.css`, `${IOS}/ReplyQuote.swift`],
  [".link-card", `${CHAT}/chat.css`, `${IOS}/LinkPreviewView.swift`],
  [".research-job", `${CHAT}/chat.css`, `${IOS}/ResearchView.swift`],
  [".toast", `${CHAT}/chat.css`, `${IOS}/ChatViewParts.swift`]
] as const;

export function parity(files: Map<string, string>): Problem[] {
  return COUNTERPARTS.flatMap(([selector, css, swift]): Problem[] => {
    const rule = files.get(css)?.split(`\n${selector} {`)[1]?.split("}")[0];
    const web = /border-radius: ([\d.]+)px/.exec(rule ?? "")?.[1];
    const ios = [
      ...(files.get(swift) ?? "").matchAll(/cornerRadius: ([\d.]+)/g)
    ].map((m) => m[1]);
    // A renamed selector or file must not pass as "no difference".
    if (web === undefined || ios.length === 0) {
      return [
        ["parity", css, `${selector}: counterpart not found, update across.ts`]
      ];
    }
    if (ios.includes(web)) return [];
    const seen = [...new Set(ios)].join(", ");
    return [["parity", css, `${selector} radius ${web}, ${swift} has ${seen}`]];
  });
}

/** Text colour on the surfaces it is drawn on; WCAG AA wants 4.5. */
const PAIRS = [
  ["text", "bg"],
  ["muted", "bg"],
  ["muted", "surface"],
  ["accent-text", "accent"],
  ["accent", "bg"],
  ["accent", "surface"],
  ["ok", "surface"],
  ["warn", "surface"],
  ["danger", "surface"]
] as const;

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(files: Map<string, string>): Problem[] {
  const path = `${CHAT}/tokens.css`;
  const [light = "", dark = ""] = (files.get(path) ?? "").split(
    '[data-mode="dark"]'
  );
  return Object.entries({ light, dark }).flatMap(([mode, source]) =>
    PAIRS.flatMap(([on, under]): Problem[] => {
      const [a, b] = [on, under].map((name) => {
        const hex = new RegExp(`--${name}: (#[\\da-f]{6});`).exec(source)?.[1];
        if (!hex) throw new Error(`--${name} is not a hex colour in ${path}`);
        return luminance(hex);
      });
      const [hi = 0, lo = 0] = [a ?? 0, b ?? 0].toSorted((x, y) => y - x);
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio >= 4.5) return [];
      const text = `${mode}: ${on} on ${under} is ${ratio.toFixed(2)}:1`;
      return [["contrast", path, text]];
    })
  );
}

/** Web buttons, at the largest size any rule (e.g. a touch one) gives them. */
export function webTargets(files: Map<string, string>): Problem[] {
  const sizes = new Map<string, { size: number; where: string }>();
  const grown = new Map<string, number>();
  for (const [path, source] of files) {
    if (!path.endsWith(".css")) continue;
    const plain = source.replace(/\/\*[\s\S]*?\*\//g, (c) =>
      c.replace(/[^\n]/g, " ")
    );
    for (const m of plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const [, selectors = "", body = ""] = m;
      const width = /(?<![\w-])width: (\d+)px/.exec(body)?.[1];
      const inset = /(?<![\w-])inset: -(\d+)px/.exec(body)?.[1];
      for (const selector of selectors.split(",")) {
        const [, name, after] =
          /(\.[\w-]*(?:btn|action|close))(::after)?\s*$/.exec(selector) ?? [];
        if (!name) continue;
        if (after && inset) grown.set(name, 2 * Number(inset));
        const size = Number(width ?? 0);
        if (after || size <= (sizes.get(name)?.size ?? 0)) continue;
        const start = m.index + selectors.length - selectors.trimStart().length;
        const line = plain.slice(0, start).split("\n").length;
        sizes.set(name, { size, where: `${path}:${line}` });
      }
    }
  }
  return [...sizes].flatMap(([name, { size, where }]): Problem[] => {
    const hit = size + (grown.get(name) ?? 0);
    return hit < MIN_TARGET
      ? [["touch-target", where, `${name} is ${hit}`]]
      : [];
  });
}
