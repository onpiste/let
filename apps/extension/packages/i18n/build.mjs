import fs from "node:fs";
import path from "node:path";

import esbuild from "esbuild";

/**
 * @param i18nPath {string}
 */
export async function build(i18nPath) {
  /** @type {import('esbuild').Plugin} */
  const variant = {
    name: "i18n-variant",
    setup(pluginBuild) {
      pluginBuild.onResolve({ filter: /^\.\/lib\/i18n-dev$/ }, () => ({
        path: i18nPath
      }));
    }
  };

  await esbuild.build({
    entryPoints: ["./index.ts"],
    tsconfig: "./tsconfig.json",
    bundle: true,
    packages: "bundle",
    target: "es6",
    outdir: "./dist",
    sourcemap: true,
    format: "esm",
    plugins: [variant]
  });

  const outDir = path.resolve("..", "..", "dist");
  const localePath = path.resolve(outDir, "_locales");
  if (fs.existsSync(localePath)) {
    fs.rmSync(localePath, { recursive: true });
  }
  fs.cpSync(path.resolve("locales"), localePath, { recursive: true });

  console.log("I18n build complete");
}
