import type { ChatAgentStepHistory, ChatSession, Message } from "@onpiste/storage";
import { Actors } from "@onpiste/storage";
import html2canvas from "html2canvas-pro";

/**
 * Extract task execution results from messages
 * Filters SYSTEM messages with TASK_OK, TASK_FAIL, and STEP_OK states that contain results
 */
export function extractTaskResults(messages: Message[]): string {
  const results: string[] = [];

  for (const message of messages) {
    // Check if it's a SYSTEM message with task completion states
    if (message.actor === Actors.SYSTEM) {
      const content = message.content;

      // Check for task completion indicators in content
      // These typically appear in messages with TASK_OK or TASK_FAIL states
      if (
        content.includes("task.ok") ||
        content.includes("task.fail") ||
        content.includes("step.ok") ||
        content.length > 50 // Significant system messages likely contain results
      ) {
        results.push(`[${new Date(message.timestamp).toLocaleString()}] ${content}`);
      }
    }
  }

  if (results.length === 0) {
    return "No task results found.";
  }

  return results.join("\n\n");
}

/**
 * Format complete session data as JSON string
 */
export function formatSessionData(
  session: ChatSession,
  agentHistory?: ChatAgentStepHistory | null,
): string {
  const sessionData = {
    session: {
      id: session.id,
      title: session.title,
      createdAt: new Date(session.createdAt).toISOString(),
      updatedAt: new Date(session.updatedAt).toISOString(),
      url: session.url,
      messageCount: session.messageCount,
    },
    messages: session.messages.map((msg) => ({
      id: msg.id,
      actor: msg.actor,
      content: msg.content,
      timestamp: new Date(msg.timestamp).toISOString(),
    })),
    agentStepHistory: agentHistory
      ? {
          task: agentHistory.task,
          history: agentHistory.history,
          timestamp: new Date(agentHistory.timestamp).toISOString(),
        }
      : null,
  };

  return JSON.stringify(sessionData, null, 2);
}

/**
 * Generic file download utility
 */
export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generate chat screenshot by converting HTML to image
 * @deprecated Use generateShareImage instead for better quality shareable images
 */
export async function generateChatScreenshot(messagesContainer: HTMLElement): Promise<string> {
  const computedStyle = window.getComputedStyle(messagesContainer);
  const backgroundColor = computedStyle.backgroundColor || "#ffffff";

  const canvas = await html2canvas(messagesContainer, {
    backgroundColor: backgroundColor === "rgba(0, 0, 0, 0)" ? "#ffffff" : backgroundColor,
    scale: 2, // Higher quality
    logging: false,
    useCORS: true,
  });

  return canvas.toDataURL("image/png");
}

/**
 * Generate high-quality shareable image from share modal content
 */
export async function generateShareImage(shareContentContainer: HTMLElement): Promise<string> {
  // Find the inner card container (the one with border and shadow)
  const cardElement = (shareContentContainer.querySelector(":scope > div") ||
    shareContentContainer) as HTMLElement;

  // Temporarily make it visible for capture
  const originalOpacity = cardElement.style.opacity;
  const originalZIndex = cardElement.style.zIndex;
  cardElement.style.opacity = "1";
  cardElement.style.zIndex = "9999";

  try {
    // Get computed styles for background from the original element
    const computedStyle = window.getComputedStyle(cardElement);
    const backgroundColor = computedStyle.backgroundColor || "#ffffff";

    const canvas = await html2canvas(cardElement, {
      backgroundColor: backgroundColor === "rgba(0, 0, 0, 0)" ? "#ffffff" : backgroundColor,
      scale: 2, // Higher quality for social media
      logging: false,
      useCORS: true,
      allowTaint: true,
      width: cardElement.scrollWidth,
      height: cardElement.scrollHeight,
      windowWidth: cardElement.scrollWidth,
      windowHeight: cardElement.scrollHeight,
    });

    return canvas.toDataURL("image/png", 1.0);
  } finally {
    // Restore original styles
    cardElement.style.opacity = originalOpacity;
    cardElement.style.zIndex = originalZIndex;
  }
}

/**
 * Download screenshot as image file
 * @param imageDataUrl - Data URL from canvas (e.g., "data:image/png;base64,...")
 */
export function downloadScreenshot(imageDataUrl: string, filename: string): void {
  // Convert data URL to blob
  const response = fetch(imageDataUrl);
  response
    .then((res) => res.blob())
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", filename);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    })
    .catch((error) => {
      console.error("Failed to download screenshot:", error);
      // Fallback: try direct download using data URL
      const link = document.createElement("a");
      link.setAttribute("href", imageDataUrl);
      link.setAttribute("download", filename);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });
}
