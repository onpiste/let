import { extensionAuthStore } from "../auth/extensionAuth";
import type { Message } from "../chat/types";
import { API_URL } from "../constants";

const MAX_RETRIES = 2;
const RETRY_DELAY = 1000; // 1 second

export interface FeedbackPayload {
  type: "thumbs_down" | "complaint";
  url: string;
  sessionId: string;
  messages: Array<{
    actor: string;
    content: string;
    timestamp: number;
  }>;
  targetMessage?: {
    actor: string;
    content: string;
    timestamp: number;
  };
  userFeedback?: string;
  userId?: string;
  timestamp: number;
}

export interface FeedbackResponse {
  success: boolean;
  error?: string;
}

async function submitFeedback(payload: FeedbackPayload, retryCount = 0): Promise<FeedbackResponse> {
  try {
    const token = await extensionAuthStore.getToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}/api/feedback`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      if (retryCount < MAX_RETRIES && (response.status >= 500 || response.status === 429)) {
        console.warn(`Feedback submission failed (attempt ${retryCount + 1}), retrying...`);
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY * (retryCount + 1)));
        return submitFeedback(payload, retryCount + 1);
      }
      return {
        success: false,
        error: errorData.message || `API submission failed (${response.status})`,
      };
    }

    return await response.json();
  } catch (error) {
    if (retryCount < MAX_RETRIES && error instanceof TypeError) {
      console.warn(`Network error (attempt ${retryCount + 1}), retrying...`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY * (retryCount + 1)));
      return submitFeedback(payload, retryCount + 1);
    }

    console.error("Failed to submit feedback:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Submit feedback for a message (thumbs down)
 */
export async function submitMessageFeedback(
  targetMessage: Message,
  sessionId: string,
  messages: Message[],
  url: string,
): Promise<FeedbackResponse> {
  const userProfile = await extensionAuthStore.getUserProfile();
  const payload: FeedbackPayload = {
    type: "thumbs_down",
    url,
    sessionId,
    messages: messages.map((msg) => ({
      actor: msg.actor,
      content: msg.content,
      timestamp: msg.timestamp,
    })),
    targetMessage: {
      actor: targetMessage.actor,
      content: targetMessage.content,
      timestamp: targetMessage.timestamp,
    },
    userId: userProfile?.id,
    timestamp: Date.now(),
  };
  return submitFeedback(payload);
}

/**
 * Submit general feedback/complaint
 */
export async function submitGeneralFeedback(
  userFeedback: string,
  sessionId: string,
  messages: Message[],
  url: string,
): Promise<FeedbackResponse> {
  const userProfile = await extensionAuthStore.getUserProfile();
  const payload: FeedbackPayload = {
    type: "complaint",
    url,
    sessionId,
    messages: messages.map((msg) => ({
      actor: msg.actor,
      content: msg.content,
      timestamp: msg.timestamp,
    })),
    userFeedback,
    userId: userProfile?.id,
    timestamp: Date.now(),
  };
  return submitFeedback(payload);
}
