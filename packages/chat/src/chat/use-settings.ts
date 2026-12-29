import { useEffect, useState } from "react";

import type { PublicSettings } from "@cot/shared";

import { api, type AgentHandle } from "../lib/assistant-rpc";
import { devLog } from "../lib/dev-log";

/** The user's settings, read again on every connection; null until then. */
export function useSettings(agent: AgentHandle, connected: boolean) {
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  useEffect(() => {
    if (!connected) return;
    api(agent)
      .getSettings()
      .then(setSettings)
      .catch((e: unknown) =>
        devLog.warn("chat", "Loading settings failed", { error: String(e) })
      );
  }, [agent, connected]);
  return [settings, setSettings] as const;
}
