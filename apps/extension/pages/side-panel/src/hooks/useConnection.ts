import { t } from "@onpiste/i18n";
import { Actors, type Message } from "@onpiste/storage";
import { useCallback, useRef } from "react";
import type { AgentEvent } from "../types/event";
import { EventType } from "../types/event";
import type { PageContentPayload } from "../types/pageContent";

interface UseConnectionProps {
  onTaskState: (event: AgentEvent) => void;
  onMessage: (message: Message) => void;
  onInputEnabled: (enabled: boolean) => void;
  onShowStopButton: (show: boolean) => void;
  onProcessingSpeech: (processing: boolean) => void;
  onInputText?: (text: string) => void;
}

interface UseConnectionReturn {
  setupConnection: () => void;
  stopConnection: () => void;
  sendMessage: (message: any) => void;
  isConnected: () => boolean;
  requestPageContent: (tabId: number) => Promise<PageContentPayload>;
}

export const useConnection = ({
  onTaskState,
  onMessage,
  onInputEnabled,
  onShowStopButton,
  onProcessingSpeech,
  onInputText,
}: UseConnectionProps): UseConnectionReturn => {
  const portRef = useRef<chrome.runtime.Port | null>(null);
  const pendingPageContentRequests = useRef<
    Map<
      string,
      {
        resolve: (value: PageContentPayload) => void;
        reject: (error: Error) => void;
      }
    >
  >(new Map());

  // Stop connection
  const stopConnection = useCallback(() => {
    if (portRef.current) {
      portRef.current.disconnect();
      portRef.current = null;
    }
  }, []);

  // Setup connection management
  const setupConnection = useCallback(() => {
    // Only setup if no existing connection
    if (portRef.current) {
      return;
    }

    try {
      portRef.current = chrome.runtime.connect({ name: "side-panel-connection" });

      portRef.current.onMessage.addListener((message: any) => {
        // Add type checking for message
        if (message && message.type === EventType.EXECUTION) {
          onTaskState(message);
        } else if (message && message.type === "cancel_task_result") {
          if (!message.success) {
            onMessage({
              actor: Actors.SYSTEM,
              content: message.error || t("bg_errors_noRunningTask"),
              timestamp: Date.now(),
            });
            onInputEnabled(true);
            onShowStopButton(false);
          }
        } else if (message && message.type === "page_content") {
          // Handle page content response
          const requestId = message.requestId;
          const pending = pendingPageContentRequests.current.get(requestId);
          if (pending) {
            pending.resolve({
              content: message.content,
              title: message.title,
              url: message.url,
              sourceType: message.sourceType,
              segments: message.segments,
            });
            pendingPageContentRequests.current.delete(requestId);
          }
        } else if (message && message.type === "error") {
          // Check if this is an error response to a page content request
          const requestId = message.requestId;
          if (requestId) {
            const pending = pendingPageContentRequests.current.get(requestId);
            if (pending) {
              pending.reject(new Error(message.error || "Failed to get page content"));
              pendingPageContentRequests.current.delete(requestId);
              return;
            }
          }

          // Handle general error messages from service worker
          onMessage({
            actor: Actors.SYSTEM,
            content: message.error || t("errors_unknown"),
            timestamp: Date.now(),
          });
          onInputEnabled(true);
          onShowStopButton(false);
        } else if (message && message.type === "speech_to_text_result") {
          // Handle speech-to-text result
          if (message.text && onInputText) {
            onInputText(message.text);
          }
          onProcessingSpeech(false);
        } else if (message && message.type === "speech_to_text_error") {
          // Handle speech-to-text error
          onMessage({
            actor: Actors.SYSTEM,
            content: message.error || t("chat_stt_recognitionFailed"),
            timestamp: Date.now(),
          });
          onProcessingSpeech(false);
        }
      });

      portRef.current.onDisconnect.addListener(() => {
        const error = chrome.runtime.lastError;
        if (error) {
          console.error(`Connection disconnected: ${error.message}`);
        }
        portRef.current = null;
        onInputEnabled(true);
        onShowStopButton(false);
      });
    } catch (error) {
      console.error("Failed to establish connection:", error);
      onMessage({
        actor: Actors.SYSTEM,
        content: t("errors_conn_serviceWorker"),
        timestamp: Date.now(),
      });
      // Clear any references since connection failed
      portRef.current = null;
    }
  }, [onTaskState, onMessage, onInputEnabled, onShowStopButton, onProcessingSpeech, onInputText]);

  // Add safety check for message sending
  const sendMessage = useCallback(
    (message: any) => {
      if (portRef.current?.name !== "side-panel-connection") {
        throw new Error("No valid connection available");
      }
      try {
        portRef.current.postMessage(message);
      } catch (error) {
        console.error("Failed to send message:", error);
        stopConnection(); // Stop connection when message sending fails
        throw error;
      }
    },
    [stopConnection],
  );

  const isConnected = useCallback(() => {
    return portRef.current !== null;
  }, []);

  const requestPageContent = useCallback((tabId: number): Promise<PageContentPayload> => {
    return new Promise((resolve, reject) => {
      if (!portRef.current) {
        reject(new Error("No connection available"));
        return;
      }

      const requestId = `page-content-${Date.now()}-${Math.random()}`;

      // Set timeout
      const timeout = setTimeout(() => {
        pendingPageContentRequests.current.delete(requestId);
        reject(new Error("Timeout waiting for page content"));
      }, 100000); // 100 second timeout

      // Store the pending request
      pendingPageContentRequests.current.set(requestId, {
        resolve: (value) => {
          clearTimeout(timeout);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timeout);
          reject(error);
        },
      });

      // Send the request
      try {
        portRef.current.postMessage({
          type: "get_page_content",
          tabId,
          requestId,
        });
      } catch (error) {
        clearTimeout(timeout);
        pendingPageContentRequests.current.delete(requestId);
        reject(error);
      }
    });
  }, []);

  return {
    setupConnection,
    stopConnection,
    sendMessage,
    isConnected,
    requestPageContent,
  };
};
