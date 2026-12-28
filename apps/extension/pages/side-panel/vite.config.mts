import { resolve } from "node:path";

import { withPageConfig } from "@runlet/extension-vite-config";

const rootDir = resolve(__dirname);

export default withPageConfig({
  publicDir: resolve(rootDir, "public"),
  build: {
    outDir: resolve(rootDir, "..", "..", "dist", "side-panel")
  }
});
