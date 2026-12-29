/** Checks that need several files at once: tokens, web buttons, web ↔ iOS. */
import { MIN_TARGET } from "./rules.ts";

/** `rule, path:line, text`, the line left out where there isn't one. */
export type Problem = [rule: string, where: string, text: string];

const CHAT = "packages/chat/src/styles";
const TOKENS = `${CHAT}/tokens.css`;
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
    const web = /border-radius: var\(--corner-(\w+)\)/.exec(rule ?? "")?.[1];
    const ios = [...(files.get(swift) ?? "").matchAll(/\bRadius\.(\w+)/g)].map(
      (m) => m[1]
    );
    // A renamed selector or file must not pass as "no difference".
    if (web === undefined || ios.length === 0) {
      return [
        ["parity", css, `${selector}: counterpart not found, update across.ts`]
      ];
    }
    if (ios.includes(web)) return [];
    const seen = [...new Set(ios)].join(", ");
    return [["parity", css, `${selector} corner ${web}, ${swift} has ${seen}`]];
  });
}

const RADIUS = "apps/mobile/Cot/Design/Radius.swift";

/** Both clients list the same corners; a pill is a Capsule on iOS. */
export function corners(files: Map<string, string>): Problem[] {
  const list = (path: string, pattern: RegExp) =>
    [...(files.get(path) ?? "").matchAll(pattern)]
      .map(([, name, value]) => `${name} ${value}`)
      .filter((step) => !step.startsWith("pill "))
      .join(", ");
  const web = list(TOKENS, /--corner-(\w+): (\d+)px/g);
  const ios = list(RADIUS, /let (\w+): CGFloat = (\d+)/g);
  return web === ios && web !== ""
    ? []
    : [["parity", RADIUS, `corners are ${ios}; tokens.css has ${web}`]];
}

/** iOS's own surfaces under `Color.muted`: page, grouped page, tag. */
const IOS_SURFACES = {
  light: ["#ffffff", "#f2f2f7", "#e5e5ea"],
  dark: ["#000000", "#1c1c1e", "#2c2c2e"]
};

/** Text colour on the surfaces it is drawn on; WCAG AA wants 4.5. */
const PAIRS = [
  ["text", "bg"],
  ["muted", "bg"],
  ["muted", "surface"],
  ["muted", "user-bubble"],
  ["accent-text", "accent-strong"],
  ["accent-strong", "bg"],
  ["accent-strong", "surface"],
  ["accent-strong", "user-bubble"],
  ["ok", "bg"],
  ["ok", "surface"],
  ["warn", "bg"],
  ["warn", "surface"],
  ["danger", "bg"],
  ["danger", "surface"],
  ["danger-text", "danger"]
] as const;

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** A role's hex colour in light and dark mode. */
function token(files: Map<string, string>, name: string) {
  const [light, dark] = (files.get(TOKENS) ?? "")
    .split('[data-mode="dark"]')
    .map((css) => new RegExp(`--${name}: (#[\\da-f]{6});`).exec(css)?.[1]);
  if (!light || !dark) {
    throw new Error(`--${name} needs a light and a dark hex in ${TOKENS}`);
  }
  return { light, dark };
}

function ratio(a: string, b: string): number {
  const [x, y] = [luminance(a) + 0.05, luminance(b) + 0.05];
  return Math.max(x, y) / Math.min(x, y);
}

export function contrast(files: Map<string, string>): Problem[] {
  return (["light", "dark"] as const).flatMap((mode) =>
    [
      ...PAIRS.map(([on, under]) => ({
        on,
        under,
        back: token(files, under)[mode]
      })),
      ...IOS_SURFACES[mode].map((back) => ({
        on: "muted",
        under: `iOS ${back}`,
        back
      }))
    ].flatMap(({ on, under, back }): Problem[] => {
      const found = ratio(token(files, on)[mode], back);
      if (found >= 4.5) return [];
      const text = `${mode}: ${on} on ${under} is ${found.toFixed(2)}:1`;
      return [["contrast", TOKENS, text]];
    })
  );
}

const PALETTE = "apps/mobile/Cot/Design/Palette.swift";
const ACCENT =
  "apps/mobile/Cot/Assets.xcassets/AccentColor.colorset/Contents.json";
/** Colour roles by their CSS and Swift names. */
const ROLES = [
  ["accent", "brand"],
  ["muted", "muted"],
  ["accent-text", "onAccent"],
  ["ok", "ok"],
  ["warn", "warn"],
  ["danger", "danger"],
  ["user-bubble", "userBubble"]
] as const;

/** Every role has one value, whichever client draws it. */
export function palette(files: Map<string, string>): Problem[] {
  const swift = files.get(PALETTE) ?? "";
  const roles = ROLES.map(([css, name]) => {
    const [, light = "", dark = ""] =
      new RegExp(
        `let ${name} = role\\(light: 0x(\\w{6}), dark: 0x(\\w{6})\\)`
      ).exec(swift) ?? [];
    return { css, name, where: PALETTE, ios: [light, dark] };
  });
  // The asset lists each colour as blue, green, red; light, then dark.
  const parts = [
    ...(files.get(ACCENT) ?? "").matchAll(/"(?:blue|green|red)": "0x(\w\w)"/g)
  ].map((m) => m[1]);
  const asset = [parts.slice(0, 3), parts.slice(3)].map((bgr) =>
    bgr.toReversed().join("")
  );
  return [
    ...roles,
    { css: "accent-strong", name: "AccentColor", where: ACCENT, ios: asset }
  ].flatMap(({ css, name, where, ios }): Problem[] => {
    const web = Object.values(token(files, css)).join(" / ");
    const app = ios.map((hex) => `#${hex.toLowerCase()}`).join(" / ");
    return web === app
      ? []
      : [["palette", where, `${name} is ${app}, --${css} is ${web}`]];
  });
}

/**
 * Web buttons, at the largest size any rule for the bare class (e.g. a touch
 * one) gives them; a rule for one place says nothing about the others.
 */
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
      // `-5px -6px` is up and down, then sideways; the smaller one counts.
      const inset = /(?<![\w-])inset: -(\d+)px(?: -?(\d+))?/.exec(body);
      for (const selector of selectors.split(",")) {
        const [, name, after] =
          /^\s*(\.[\w-]*(?:btn|action|close))(::after)?\s*$/.exec(selector) ??
          [];
        if (!name) continue;
        if (after && inset) {
          const [, y, x = y] = inset;
          grown.set(name, 2 * Math.min(Number(y), Number(x)));
        }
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
