import type { MCPServersState } from "agents";
import { useAgent } from "agents/react";
import { useCallback, useState } from "react";

import { ChevronLeft } from "@cot/chat/components/icons";
import {
  ASSISTANT,
  SETTINGS_SECTIONS,
  type SettingsSection,
  type User
} from "@cot/shared";

import { AccountSettings } from "./account-settings";
import { AppearanceSettings } from "./appearance-settings";
import { AppsSettings } from "./apps-settings";
import { AssistantSettings } from "./assistant-settings";
import { EmailSettings } from "./email-settings";
import { IntegrationSettings } from "./integration-settings";
import { KnowledgeSettings } from "./knowledge-settings";
import { McpSettings } from "./mcp-settings";
import { SkillsSettings } from "./skills-settings";

/**
 * Settings for the signed-in user's assistant. Talks to the same Think
 * assistant as the chat, over its WebSocket (callable methods + MCP state).
 */
export function SettingsPage({
  user,
  section,
  onBack,
  onSignOut
}: {
  user: User;
  /** Show only this one (opened from the panel behind the avatar). */
  section: SettingsSection | null;
  onBack: () => void;
  onSignOut: () => void;
}) {
  const [mcp, setMcp] = useState<MCPServersState | null>(null);
  const [epoch, setEpoch] = useState(0);
  const agent = useAgent({
    agent: ASSISTANT.agent,
    basePath: ASSISTANT.basePath,
    onOpen: useCallback(() => setEpoch((n) => n + 1), []),
    onMcpUpdate: useCallback((state: MCPServersState) => setMcp(state), [])
  });

  const shows = (name: SettingsSection) => !section || section === name;

  return (
    <div className="app">
      <header className="topbar">
        <div className="flex items-center gap-2">
          <button className="back-btn" onClick={onBack}>
            <ChevronLeft /> Back
          </button>
          <span className="font-semibold tracking-tight">
            {section ? SETTINGS_SECTIONS[section] : "Settings"}
          </span>
        </div>
      </header>
      <main className="scroll">
        <div className="column settings">
          {!section && (
            <>
              <AccountSettings
                user={user}
                agent={agent}
                onSignOut={onSignOut}
              />
              <AppearanceSettings />
              <AssistantSettings agent={agent} />
            </>
          )}
          {shows("skills") && <SkillsSettings agent={agent} epoch={epoch} />}
          {shows("knowledge") && <KnowledgeSettings />}
          {shows("apps") && <AppsSettings agent={agent} epoch={epoch} />}
          {shows("mcp") && <McpSettings agent={agent} state={mcp} />}
          {!section && (
            <>
              <IntegrationSettings user={user} agent={agent} epoch={epoch} />
              <EmailSettings agent={agent} epoch={epoch} />
            </>
          )}
        </div>
      </main>
    </div>
  );
}
