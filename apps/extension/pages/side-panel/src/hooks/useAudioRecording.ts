import { t } from "@onpiste/i18n";
import { Actors, type Message } from "@onpiste/storage";
import { useCallback, useRef, useState } from "react";

interface UseAudioRecordingProps {
  onMessage: (message: Message) => void;
  setupConnection: () => void;
  sendMessage: (message: any) => void;
}

interface UseAudioRecordingReturn {
  isRecording: boolean;
  isProcessingSpeech: boolean;
  handleMicClick: () => Promise<void>;
  setIsProcessingSpeech: (processing: boolean) => void;
}

export const useAudioRecording = ({
  onMessage,
  setupConnection,
  sendMessage,
}: UseAudioRecordingProps): UseAudioRecordingReturn => {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessingSpeech, setIsProcessingSpeech] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);

  const handleMicClick = useCallback(async () => {
    if (isRecording) {
      // Stop recording
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.stop();
      }
      // Clear the timer
      if (recordingTimerRef.current) {
        clearTimeout(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      setIsRecording(false);
      return;
    }

    try {
      // First check if permission is already granted
      const permissionStatus = await navigator.permissions.query({
        name: "microphone" as PermissionName,
      });

      if (permissionStatus.state === "denied") {
        onMessage({
          actor: Actors.SYSTEM,
          content: t("chat_stt_microphone_permissionDenied"),
          timestamp: Date.now(),
        });
        return;
      }

      // If permission is not granted, open permission page
      if (permissionStatus.state !== "granted") {
        const permissionUrl = chrome.runtime.getURL("permission/index.html");

        // Open permission page in a new window
        chrome.windows.create(
          {
            url: permissionUrl,
            type: "popup",
            width: 500,
            height: 600,
          },
          (createdWindow) => {
            if (createdWindow?.id) {
              // Listen for window close to check permission status
              chrome.windows.onRemoved.addListener(function onWindowClose(windowId) {
                if (windowId === createdWindow.id) {
                  chrome.windows.onRemoved.removeListener(onWindowClose);
                  // Check permission status after window closes
                  setTimeout(async () => {
                    try {
                      const newPermissionStatus = await navigator.permissions.query({
                        name: "microphone" as PermissionName,
                      });
                      // Only retry if permission was granted
                      if (newPermissionStatus.state === "granted") {
                        handleMicClick();
                      }
                      // If denied or prompt, do nothing - let user manually try again
                    } catch (error) {
                      console.error("Failed to check permission status:", error);
                    }
                  }, 500);
                }
              });
            }
          },
        );
        return;
      }

      // Permission granted - proceed with recording
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Clear previous audio chunks
      audioChunksRef.current = [];

      // Create MediaRecorder
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      // Handle data available event
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      // Handle stop event
      mediaRecorder.onstop = async () => {
        // Stop all tracks to release microphone
        stream.getTracks().forEach((track) => {
          track.stop();
        });

        if (audioChunksRef.current.length > 0) {
          // Create audio blob
          const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });

          // Convert blob to base64
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64Audio = reader.result as string;

            // Setup connection if not exists
            setupConnection();

            // Send audio to backend for speech-to-text conversion
            try {
              setIsProcessingSpeech(true);
              sendMessage({
                type: "speech_to_text",
                audio: base64Audio,
              });
            } catch (error) {
              console.error("Failed to send audio for speech-to-text:", error);
              onMessage({
                actor: Actors.SYSTEM,
                content: t("chat_stt_processingFailed"),
                timestamp: Date.now(),
              });
              setIsRecording(false);
              setIsProcessingSpeech(false);
            }
          };
          reader.readAsDataURL(audioBlob);
        }
      };

      // Set up 2-minute duration limit
      const maxDuration = 2 * 60 * 1000;
      recordingTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
          mediaRecorderRef.current.stop();
        }
        setIsRecording(false);
        setIsProcessingSpeech(true);
        recordingTimerRef.current = null;
      }, maxDuration);

      // Start recording
      mediaRecorder.start();
      setIsRecording(true);
    } catch (error) {
      console.error("Error accessing microphone:", error);

      let errorMessage = t("chat_stt_microphone_accessFailed");
      if (error instanceof Error) {
        if (error.name === "NotAllowedError") {
          errorMessage += t("chat_stt_microphone_grantPermission");
        } else if (error.name === "NotFoundError") {
          errorMessage += t("chat_stt_microphone_notFound");
        } else {
          errorMessage += error.message;
        }
      }

      onMessage({
        actor: Actors.SYSTEM,
        content: errorMessage,
        timestamp: Date.now(),
      });
      setIsRecording(false);
    }
  }, [isRecording, onMessage, setupConnection, sendMessage]);

  // Cleanup function to be called on unmount
  const cleanup = useCallback(() => {
    // Stop recording if active
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    // Clear recording timer
    if (recordingTimerRef.current) {
      clearTimeout(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  }, []);

  return {
    isRecording,
    isProcessingSpeech,
    handleMicClick,
    setIsProcessingSpeech,
    cleanup,
  } as UseAudioRecordingReturn & { cleanup: () => void };
};
