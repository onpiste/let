#!/usr/bin/env bun
/**
 * Fails when a gap, padding or margin isn't one of the shared steps
 * (docs/spacing.md): `--space-*` in CSS, the matching Tailwind classes in
 * TSX, `Space.*` in Swift. Runs in `bun run lint`, so it also covers the
 * iOS app, which nothing else checks on Linux. A line that truly needs
 * another number says why in a `spacing-ok: <reason>` comment.
 */
import { readFileSync } from "node:fs";

import { Glob } from "bun";

type Find = (source: string) => { index: number; text: string }[];

const matches =
  (pattern: RegExp, allowed: (m: RegExpMatchArray) => boolean): Find =>
  (source) =>
    [...source.matchAll(pattern)]
      .filter((m) => !allowed(m))
      .map((m) => ({ index: m.index, text: m[0].trim() }));

// Inside calc() a pixel size may stand for a border or dot being lined up
// with. `em` is for inline code, whose padding follows its text.
const css = matches(
  /(?<=[\s{;])(?:(?:row-|column-)?gap|(?:padding|margin)(?:-[a-z-]+)?):([^;}]+)/g,
  ([, value = ""]) =>
    !/\d(?:px|rem)/.test(value.replace(/calc\((?:[^()]|\([^()]*\))*\)/g, ""))
);

const TAILWIND_STEPS = new Set([
  "0",
  "0.5",
  "1",
  "2",
  "3",
  "4",
  "6",
  "8",
  "12"
]);
const tailwind = matches(
  /(?<=[\s"'`:])-?(?:gap(?:-[xy])?|space-[xy]|[pm][trblxyse]?)-(\d[\d.]*|\[[^\]]+\])(?=[\s"'`])/g,
  ([, step = ""]) => TAILWIND_STEPS.has(step)
);

const swiftNumber = matches(
  /\b(?:\w*[sS]pacing|minLength): *([^,)\n]+)|(?:\.padding|EdgeInsets)\(((?:[^()]|\([^()]*\))*)\)/g,
  ([, spacing, insets]) => !/(?<![\w.])\d*[1-9]/.test(spacing ?? insets ?? "")
);
// Without a spacing or an amount SwiftUI picks its own.
const swiftDefault = matches(
  /\b[HV]Stack(?:\(alignment: [^,)]+\))? \{|\.padding\((?:\.\w+)?\)/g,
  () => false
);
const swift: Find = (source) => [
  ...swiftNumber(source),
  ...swiftDefault(source)
];

const CHECKS: [glob: string, find: Find][] = [
  ["packages/chat/src/**/*.css", css],
  ["apps/web/src/**/*.css", css],
  ["apps/extension/pages/side-panel/src/**/*.css", css],
  ["packages/chat/src/**/*.tsx", tailwind],
  ["apps/web/src/**/*.tsx", tailwind],
  ["apps/extension/pages/side-panel/src/**/*.tsx", tailwind],
  ["apps/mobile/{Runlet,Share}/**/*.swift", swift]
];

const problems: string[] = [];
for (const [glob, find] of CHECKS) {
  for (const path of new Glob(glob).scanSync(".")) {
    const source = readFileSync(path, "utf8");
    const lines = source.split("\n");
    for (const { index, text } of find(source)) {
      const line = source.slice(0, index).split("\n").length;
      if (lines[line - 1]?.includes("spacing-ok:")) continue;
      problems.push(`${path}:${line}  ${text}`);
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(
    `\n${problems.length} spacing(s) off the shared scale; see docs/spacing.md.`
  );
  process.exit(1);
}
