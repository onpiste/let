import { resolve } from "node:path";

import { withPageConfig } from "@cot/extension-vite-config";

const rootDir = resolve(__dirname);
const srcDir = resolve(rootDir, "src");
const uiPackageDir = resolve(rootDir, "..", "..", "packages", "ui");

export default withPageConfig({
  resolve: {
    alias: {
      "@src": srcDir,
      "@cot/extension-ui/globals.css": resolve(
        uiPackageDir,
        "src",
        "styles",
        "globals.css"
      ),
      "@cot/extension-ui": resolve(uiPackageDir, "src"),
      // 或者更精确的映射
      "@cot/extension-ui/components": resolve(
        uiPackageDir,
        "src",
        "components"
      ),
      "@cot/extension-ui/lib": resolve(uiPackageDir, "src", "lib")
    }
  },
  publicDir: resolve(rootDir, "public"),
  build: {
    outDir: resolve(rootDir, "..", "..", "dist", "options")
  }
});
