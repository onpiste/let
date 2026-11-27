import { resolve } from "node:path";
import { withPageConfig } from "@onpiste/vite-config";

const rootDir = resolve(__dirname);
const srcDir = resolve(rootDir, "src");
const uiPackageDir = resolve(rootDir, "..", "..", "packages", "ui");

export default withPageConfig({
  resolve: {
    alias: {
      "@src": srcDir,
      "@workspace/ui/globals.css": resolve(uiPackageDir, "src", "styles", "globals.css"),
      "@workspace/ui": resolve(uiPackageDir, "src"),
      // 或者更精确的映射
      "@workspace/ui/components": resolve(uiPackageDir, "src", "components"),
      "@workspace/ui/lib": resolve(uiPackageDir, "src", "lib"),
    },
  },
  publicDir: resolve(rootDir, "public"),
  build: {
    outDir: resolve(rootDir, "..", "..", "dist", "side-panel"),
  },
});
