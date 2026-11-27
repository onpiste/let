import type { ChatAgentStepHistory, ChatSession, Message } from "@onpiste/storage";
import { Share2 } from "lucide-react";
import { useState } from "react";
import { downloadScreenshot, generateShareImage } from "../utils/export";
import { ShareModal } from "./ShareModal";

interface ExportActionsProps {
  messages: Message[];
  sessionId: string | null;
  session?: ChatSession | null;
  agentHistory?: ChatAgentStepHistory | null;
  messagesContainerRef?: React.RefObject<HTMLDivElement>;
  onToast?: (message: string, type: "success" | "error" | "info") => void;
  isDarkMode?: boolean;
}

export function ExportActions({ messages, onToast, isDarkMode = false }: ExportActionsProps) {
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);

  // Check if there's any data to export
  const hasMessages = messages.length > 0;

  // Handle generate share image
  const handleGenerateImage = async (contentRef: React.RefObject<HTMLDivElement | null>) => {
    if (!contentRef?.current) {
      onToast?.("Unable to generate image: content not found", "error");
      return;
    }

    setIsGeneratingImage(true);
    try {
      const imageBase64 = await generateShareImage(contentRef.current);
      const filename = `onpiste-share-${new Date().toISOString().split("T")[0]}.png`;
      downloadScreenshot(imageBase64, filename);
      onToast?.("Image downloaded successfully", "success");
    } catch (error) {
      console.error("Failed to generate image:", error);
      onToast?.("Failed to generate image", "error");
    } finally {
      setIsGeneratingImage(false);
    }
  };

  // Don't render if there's no messages
  if (!hasMessages) {
    return null;
  }

  return (
    <>
      <div className={`mt-4 pt-4 border-t ${isDarkMode ? "border-gray-700" : "border-gray-200"}`}>
        <button
          onClick={() => setIsShareModalOpen(true)}
          disabled={isGeneratingImage}
          className={`flex items-center space-x-2 px-3 py-2 text-sm font-medium transition-colors ${
            isDarkMode ? "text-gray-300 hover:bg-gray-800" : "text-gray-700 hover:bg-gray-100"
          } ${isGeneratingImage ? "opacity-50 cursor-not-allowed" : ""}`}
          title="Share chat conversation"
        >
          {isGeneratingImage ? (
            <div className="w-4 h-4 animate-spin border-2 border-gray-400 border-t-transparent rounded-full" />
          ) : (
            <Share2 className="w-4 h-4" />
          )}
          <span>{isGeneratingImage ? "Generating..." : "Share"}</span>
        </button>
      </div>

      {/* Share Modal */}
      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        messages={messages}
        onToast={onToast}
        isDarkMode={isDarkMode}
        onGenerateImage={handleGenerateImage}
      />
    </>
  );
}
