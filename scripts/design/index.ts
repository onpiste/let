#!/usr/bin/env bun
/**
 * Checks the web and iOS styles against docs/design.md and each other.
 * `bun run lint:design` lists everything and never fails; add rule names
 * (`bun run lint:design radius motion`) to see only those. `--strict`, part
 * of `bun run lint`, checks the ENFORCED rules and fails on any finding; a
 * rule joins them once its scale is agreed and its list is empty. A line that
 * needs its value says why in a `design-ok: <reason>` comment.
 */
import { readFileSync } from "node:fs";

import { Glob } from "bun";

import {
  contrast,
  palette,
  parity,
  type Problem,
  webTargets
} from "./across.ts";
import { RULES } from "./rules.ts";

const GLOBS = [
  "packages/chat/src/**/*.css",
  "apps/web/src/**/*.css",
  "apps/extension/pages/side-panel/src/**/*.css",
  "apps/mobile/{Cot,Share}/**/*.swift",
  "apps/mobile/Cot/Assets.xcassets/AccentColor.colorset/Contents.json"
];
const ENFORCED = [
  "colour",
  "palette",
  "contrast",
  "touch-target",
  "reduce-motion"
];
// Where the shared values themselves are defined.
const DEFINITIONS = /\/tokens\.css$|\/Cot\/Design\/|\.json$/;

const files = new Map<string, string>();
for (const glob of GLOBS) {
  const paths = [...new Glob(glob).scanSync(".")];
  for (const path of paths.toSorted((a, b) => a.localeCompare(b))) {
    files.set(path, readFileSync(path, "utf8"));
  }
}

const problems: Problem[] = [
  ...parity(files),
  ...palette(files),
  ...contrast(files),
  ...webTargets(files)
];
for (const [path, source] of files) {
  if (DEFINITIONS.test(path)) continue;
  const lines = source.split("\n");
  for (const rule of RULES) {
    const find = path.endsWith(".css") ? rule.css : rule.swift;
    for (const { index, text } of find?.(source) ?? []) {
      const line = source.slice(0, index).split("\n").length;
      if (lines[line - 1]?.includes("design-ok:")) continue;
      problems.push([
        rule.name,
        `${path}:${line}`,
        text.replaceAll(/\s+/g, " ")
      ]);
    }
  }
}

const hints = new Map([
  ...RULES.map(({ name, hint }) => [name, hint] as const),
  ["parity", "same component, different radius on web and iOS"] as const,
  [
    "palette",
    "a colour role with another value on iOS than on the web"
  ] as const,
  ["contrast", "text below WCAG AA (4.5:1)"] as const
]);
const strict = process.argv.includes("--strict");
const wanted = strict ? ENFORCED : process.argv.slice(2);
const unknown = wanted.filter((name) => !hints.has(name));
if (unknown.length > 0) {
  console.error(
    `No rule ${unknown.join(", ")}; there is ${[...hints.keys()].join(", ")}.`
  );
  process.exit(1);
}

if (strict) {
  const found = problems.filter(([rule]) => ENFORCED.includes(rule));
  for (const [rule, where, text] of found) {
    console.error(`${where}  ${rule}: ${text}`);
  }
  if (found.length > 0) {
    console.error(`\n${found.length} design problem(s); see docs/design.md.`);
  }
  process.exit(found.length > 0 ? 1 : 0);
}

const print = (line: string) => process.stdout.write(`${line}\n`);
const summary: string[] = [];
for (const [name, hint] of hints) {
  if (wanted.length > 0 && !wanted.includes(name)) continue;
  const found = problems.filter(([rule]) => rule === name);
  const ios = found.filter(([, where]) => where.includes(".swift")).length;
  print(`\n${name}: ${hint}`);
  for (const [, where, text] of found) print(`  ${where}  ${text}`);
  summary.push(
    `${name.padEnd(14)} ${String(found.length).padStart(3)}  (web ${found.length - ios}, iOS ${ios})`
  );
}
print(`\n${summary.join("\n")}`);
