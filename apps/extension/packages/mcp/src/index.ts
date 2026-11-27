#!/usr/bin/env node
import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { program } from "commander";

// Export constants for external use
export { BROWSER_OPERATIONS } from "@/constants/browser-operations";

import { BrowserStateResource } from "@/resources/browser-state";
import type { Resource } from "@/resources/resource";
import { createServerWithTools } from "@/server";
import * as common from "@/tools/common";
import * as custom from "@/tools/custom";
import * as onpiste from "@/tools/nanobrowser";
import * as snapshot from "@/tools/snapshot";
import type { Tool } from "@/tools/tool";

import packageJSON from "../package.json";

function setupExitWatchdog(server: Server) {
  process.stdin.on("close", async () => {
    setTimeout(() => process.exit(0), 15000);
    await server.close();
    process.exit(0);
  });
}

// Common browser automation tools
const commonTools: Tool[] = [
  common.goBack(false), // Basic back navigation without snapshot
  common.goForward(false), // Basic forward navigation without snapshot
  common.refreshPage(false), // Page refresh without snapshot
  common.wait, // Wait for specified time
  common.pressKey, // Press single key
  common.sendKeys, // Send key combinations
  common.scrollToPercent(false), // Scroll to percentage without snapshot
  common.scrollBy(false), // Scroll by pixels without snapshot
  common.scrollToText(false), // Scroll to text without snapshot
  common.waitForElement, // Wait for element to appear
  common.switchTab, // Switch between tabs
  common.openTab, // Open new tab
  common.closeTab, // Close tab
  common.getTabs, // Get tab information
  common.getUrl, // Get current URL
  common.getTitle, // Get current page title
];

// Custom tools for debugging and media
const customTools: Tool[] = [
  custom.getConsoleLogs, // Get console logs
  custom.screenshot, // Take screenshots
];

// Snapshot-based tools (with automatic snapshots)
const snapshotTools: Tool[] = [
  common.goBack(true), // Back navigation with snapshot
  common.goForward(true), // Forward navigation with snapshot
  common.refreshPage(true), // Page refresh with snapshot
  common.scrollToPercent(true), // Scroll to percentage with snapshot
  common.scrollBy(true), // Scroll by pixels with snapshot
  common.scrollToText(true), // Scroll to text with snapshot
  snapshot.snapshot, // Pure snapshot tool
  snapshot.click, // Click with snapshot
  snapshot.type, // Type with snapshot
  snapshot.selectOption, // Select option with snapshot
];

// Onpiste tools - primary functionality
const onpisteTools: Tool[] = [
  onpiste.runTask, // Primary onpiste capability
  onpiste.navigateToUrl, // Enhanced navigation
];

// Combined tools with onpiste as priority, then snapshot tools, then common tools, then custom tools
const allTools: Tool[] = [
  ...onpisteTools, // Onpiste tools first (highest priority)
  ...snapshotTools, // Snapshot-based tools (high priority for AI interaction)
  ...commonTools, // Common browser automation tools
  ...customTools, // Custom debugging and media tools
];

const resources: Resource[] = [new BrowserStateResource()];

async function createServer(): Promise<Server> {
  return createServerWithTools({
    name: "onpiste-mcp-server",
    version: packageJSON.version,
    tools: allTools,
    resources,
  });
}

/**
 * Note: Tools must be defined *before* calling `createServer` because only declarations are hoisted, not the initializations
 */
program
  .version(`Version ${packageJSON.version}`)
  .name(packageJSON.name)
  .action(async () => {
    const server = await createServer();
    setupExitWatchdog(server);

    const transport = new StdioServerTransport();
    await server.connect(transport);
  });
program.parse(process.argv);
