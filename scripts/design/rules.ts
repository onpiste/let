/** What the design check looks for in one file at a time (docs/design.md). */
interface Finding {
  index: number;
  text: string;
}
type Find = (source: string) => Finding[];
export interface Rule {
  name: string;
  hint: string;
  css?: Find;
  swift?: Find;
}

/** From here on it is a set piece (the home screen's entrance), not feedback. */
const SET_PIECE = 400;
/** Apple's minimum touch target, in points. */
export const MIN_TARGET = 44;

const matches =
  (pattern: RegExp, bad: (m: RegExpMatchArray) => boolean = () => true): Find =>
  (source) =>
    [...source.matchAll(pattern)]
      .filter((m) => bad(m))
      .map((m) => ({ index: m.index, text: m[0].trim() }));

const all =
  (...finds: Find[]): Find =>
  (source) =>
    finds.flatMap((find) => find(source));

const cssDuration = matches(
  /(?<=[\s{;])(?:animation|transition)(?:-duration)?:\s*([^;}]+)/g,
  ([, value = ""]) =>
    // Loops (spinners, pulses) keep their own tempo.
    !value.includes("infinite") &&
    value
      .replace(/\([^)]*\)/g, "")
      .split(",")
      .some((part) => {
        // The first time is the duration, a second one the delay.
        const time = /([\d.]+)(m?s)\b/.exec(part);
        if (time === null) return false;
        const ms = Math.round(Number(time[1]) * (time[2] === "s" ? 1e3 : 1));
        return ms < SET_PIECE;
      })
);

/** A small fixed frame that is all there is to a button's label. */
const swiftTarget: Find = (source) => {
  const lines = source.split("\n");
  const indent = (line: string) => line.length - line.trimStart().length;
  return matches(
    /\.frame\(width: (\d+), height: (\d+)\)/g,
    ({ 1: w, 2: h, index = 0 }) => {
      const side = Math.min(Number(w), Number(h));
      // Below 20 it is a dot or a rule, not something to tap.
      if (side < 20 || side >= MIN_TARGET) return false;
      const at = source.slice(0, index).split("\n").length - 1;
      let depth = indent(lines[at] ?? "");
      // Grown by a later modifier of the same view.
      const end = lines.findIndex((l, i) => i > at && indent(l) < depth);
      if (lines.slice(at, end).some((l) => l.includes(".touchTarget("))) {
        return false;
      }
      // Up past the view being framed, to the block that holds it.
      for (let i = at - 1, level = 0; i >= 0 && level < 2; i--) {
        const line = lines[i] ?? "";
        if (line.trim() === "" || indent(line) >= depth) continue;
        depth = indent(line);
        level++;
        if (/\bButton\b|\blabel: \{|\bShareLink\b/.test(line)) return true;
      }
      return false;
    }
  )(source);
};

export const RULES: Rule[] = [
  {
    name: "radius",
    hint: "a corner that isn't --corner-* or Radius.*",
    css: matches(/(?<=[\s{;])border(?:-[a-z]+)*-radius:[^;}]*\d(?:px|rem)/g),
    swift: matches(/\b(?:cornerRadius|\w+(?:Leading|Trailing)Radius): [\d.]+/g)
  },
  {
    name: "type",
    hint: "a size that isn't --type-*, or one fixed on iOS (ignores the user's text size)",
    // clamp() is a page title, sized by the window.
    css: matches(/(?<=[\s{;])font-size:(?!\s*clamp)[^;}]*\d(?:px|rem)/g),
    swift: matches(/\.system\(size: [^)]+\)/g)
  },
  {
    name: "colour",
    hint: "literal or system colour instead of a colour role",
    css: all(
      matches(
        /(?<=[\s{;])(?!mask)[a-z-]+:[^;}]*(?:#[\da-f]{3,8}\b|\brgba?\()[^;}]*/gi
      ),
      // The brand orange doesn't read as text or under it.
      matches(/(?<=[\s{;])color: var\(--accent\)/g),
      matches(/background: var\(--accent\);\s*color: var\(--accent-text\)/g)
    ),
    swift: all(
      matches(
        /\b(?:UI)?Color\(red:|(?:\bColor|(?<=[(:] ?))\.(?:red|green|orange|yellow|blue|indigo|gray)\b/g
      ),
      // The system's quieter greys are too faint to read; Color.muted isn't.
      matches(
        /(?<!== |\.pill\()\.(?:secondary|tertiary|quaternary)\b|\.(?:secondary|tertiary)Label\b/g
      )
    )
  },
  {
    name: "button",
    hint: "a system button style; use .pill(…) or .quiet, the web's shapes",
    swift: matches(/\.buttonStyle\(\.bordered(?:Prominent)?\)/g)
  },
  {
    name: "motion",
    hint: "a time that isn't --time-*, or a curve written inline on iOS",
    css: cssDuration,
    swift: matches(
      /\.(?:spring|easeOut|easeIn|easeInOut)\([^)]*?([\d.]+)[^)]*\)/g,
      ([text, seconds]) =>
        text.startsWith(".spring") || Number(seconds) * 1e3 < SET_PIECE
    )
  },
  {
    name: "reduce-motion",
    hint: "moves or scales whatever Reduce Motion says; wrap it in Motion.moving or Motion.enter",
    swift: (source) =>
      source.includes("accessibilityReduceMotion")
        ? []
        : matches(
            /(?<!Motion\.(?:moving|enter)\()\.(?:spring\(|(?:snappy|bouncy|settle|morph)\b|move\(edge|scale(?:\.combined|\)))/g
          )(source)
  },
  {
    name: "touch-target",
    hint: `button smaller than ${MIN_TARGET} on a touch screen`,
    swift: swiftTarget
  }
];
