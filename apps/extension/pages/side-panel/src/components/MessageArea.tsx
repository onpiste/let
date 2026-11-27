import type { FavoritePrompt, Message } from "@onpiste/storage";
import type React from "react";
import useDarkMode from "../hooks/useDarkMode";
import type { ChainStep } from "./MessageList";
import MessageList from "./MessageList";
import WelcomeMessage from "./WelcomeMessage";

type Props = {
  messages: Message[];
  messagesContainerRef: React.RefObject<HTMLDivElement | null>;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  currentSessionId: string | null;
  currentUrl: string;
  onToast: (msg: string, type?: "success" | "error" | "info") => void;
  onGenerateShareImage: (contentRef: React.RefObject<HTMLElement | null>) => Promise<void>;
  favoritePrompts: FavoritePrompt[];
  onBookmarkSelect: (bookmark: FavoritePrompt) => Promise<void>;
  onBookmarkUpdateTitle: (id: number, title: string) => Promise<void>;
  onBookmarkDelete: (id: number) => Promise<void>;
  onBookmarkReorder: (draggedId: number, targetId: number) => Promise<void>;
  isHistoricalSession?: boolean;
  isGenerating?: boolean;
  chainOfThoughtSteps?: ChainStep[];
};

export default function MessageArea({
  messages,
  messagesContainerRef,
  messagesEndRef,
  currentSessionId,
  currentUrl,
  onToast,
  onGenerateShareImage,
  favoritePrompts,
  onBookmarkSelect,
  onBookmarkUpdateTitle,
  onBookmarkDelete,
  onBookmarkReorder,
  isHistoricalSession = false,
  isGenerating = false,
  chainOfThoughtSteps = [],
}: Props) {
  const isDarkMode = useDarkMode();

  return (
    <div
      ref={messagesContainerRef as any}
      className={`flex-1 overflow-x-hidden overflow-y-scroll scroll-smooth px-3 py-0 ${
        isDarkMode ? "bg-slate-900/80" : ""
      }`}
    >
      {messages.length > 0 ? (
        <MessageList
          messages={messages}
          isDarkMode={isDarkMode}
          sessionId={currentSessionId || undefined}
          currentUrl={currentUrl}
          onToast={onToast}
          onGenerateShareImage={onGenerateShareImage}
          isHistoricalSession={isHistoricalSession}
          isGenerating={isGenerating}
          chainOfThoughtSteps={chainOfThoughtSteps}
        />
      ) : (
        <WelcomeMessage isDarkMode={isDarkMode} />
      )}
      <div ref={messagesEndRef as any} />
    </div>
  );
}
