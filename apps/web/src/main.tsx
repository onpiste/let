import "./styles/index.css";
import { createRoot } from "react-dom/client";

import { startDevLog } from "@runlet/chat/lib/dev-log";

import App from "./app";

startDevLog();

const container = document.getElementById("root");
if (!container) throw new Error("index.html is missing #root");
createRoot(container).render(<App />);
