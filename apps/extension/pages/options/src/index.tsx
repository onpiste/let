import Options from "@src/Options";

import "@src/index.css";
import "@cot/extension-ui/globals.css";
import "@src/cot-theme.css";
import { createRoot } from "react-dom/client";

import { applyTheme } from "@cot/extension-shared/lib/theme";

applyTheme();

function init() {
  const appContainer = document.querySelector("#app-container");
  if (!appContainer) {
    throw new Error("Can not find #app-container");
  }
  const root = createRoot(appContainer);
  appContainer.className = "min-w-[768px]";
  root.render(<Options />);
}

init();
