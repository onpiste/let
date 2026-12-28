import { resolve } from "node:path";

import { withPageConfig } from "@runlet/extension-vite-config";

const rootDir = resolve(__dirname);
const srcDir = resolve(rootDir, "src");
const uiPackageDir = resolve(rootDir, "..", "..", "packages", "ui");

export default withPageConfig({
  resolve: {
    alias: {
      "@src": srcDir,
      "@runlet/extension-ui/globals.css": resolve(
        uiPackageDir,
        "src",
        "styles",
        "globals.css"
      ),
      "@runlet/extension-ui": resolve(uiPackageDir, "src"),
      // 或者更精确的映射
      "@runlet/extension-ui/components": resolve(
        uiPackageDir,
        "src",
        "components"
      ),
      "@runlet/extension-ui/lib": resolve(uiPackageDir, "src", "lib")
    }
  },
  publicDir: resolve(rootDir, "public"),
  build: {
    outDir: resolve(rootDir, "..", "..", "dist", "options")
  }
});
