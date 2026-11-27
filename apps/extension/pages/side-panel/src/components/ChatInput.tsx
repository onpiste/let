import { t } from "@onpiste/i18n";
import { notionSettingsStore } from "@onpiste/storage";
import { CustomCommandService } from "@onpiste/storage/lib/services/customCommandService";
import { Button } from "@workspace/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Loader2, Mic } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Mode } from "../types/mode";
import type { SuggestionItem, TabReference } from "../types/tab";
import TabPill from "./TabPill";
import TabSuggestions from "./TabSuggestions";

interface ChatInputProps {
  onSendMessage: (text: string, mode: Mode, selectedTabs?: TabReference[]) => void;
  onStopTask: () => void;
  onMicClick?: () => void;
  isRecording?: boolean;
  isProcessingSpeech?: boolean;
  disabled: boolean;
  showStopButton: boolean;
  setContent?: (setter: (text: string) => void) => void;
  isDarkMode?: boolean;
  // Historical session ID - if provided, shows replay button instead of send button
  historicalSessionId?: string | null;
  onReplay?: (sessionId: string) => void;
  placeholder?: string;
  // Mode toggle props
  mode?: Mode;
  onModeChange?: (mode: Mode) => void;
  nanoAiAvailable?: boolean;
  // Loading state for ask questions
  isGeneratingAnswer?: boolean;
  // Callback to trigger scroll after message sent
  onMessageSent?: () => void;
}

export default function ChatInput({
  onSendMessage,
  onStopTask,
  onMicClick,
  isRecording = false,
  isProcessingSpeech = false,
  disabled,
  showStopButton,
  setContent,
  isDarkMode = false,
  historicalSessionId,
  onReplay,
  placeholder,
  mode = "ask",
  onModeChange,
  nanoAiAvailable = false,
  isGeneratingAnswer = false,
  onMessageSent,
}: ChatInputProps) {
  const [text, setText] = useState("");
  const isInputDisabled = disabled;
  const isSendButtonDisabled = useMemo(
    () => disabled || isGeneratingAnswer || text.trim() === "",
    [disabled, isGeneratingAnswer, text],
  );
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Tab suggestions state (now includes commands)
  const [tabSuggestions, setTabSuggestions] = useState<SuggestionItem[]>([]);
  const [selectedTabIndex, setSelectedTabIndex] = useState(0);
  const [showTabSuggestions, setShowTabSuggestions] = useState(false);
  const [selectedTabs, setSelectedTabs] = useState<TabReference[]>([]);
  const modeSelectTriggerClassName = isDarkMode
    ? "bg-slate-700 text-slate-100 hover:bg-slate-600"
    : "bg-gray-100 text-slate-900 hover:bg-gray-200";
  const modeSelectContentClassName = isDarkMode
    ? "border-slate-600 bg-slate-800 text-slate-100 shadow-lg"
    : "border-slate-200 bg-white text-slate-900";
  const modeSelectItemClassName = isDarkMode
    ? "text-slate-100 focus:!bg-slate-700 data-[highlighted]:!bg-slate-700 data-[state=checked]:!bg-slate-700/80 focus:!text-slate-100 data-[highlighted]:!text-slate-100 data-[state=checked]:!text-slate-100 [&_svg]:!text-slate-100"
    : "text-slate-900 focus:!bg-sky-100 data-[highlighted]:!bg-sky-100 data-[state=checked]:!bg-sky-50";

  // Handle text changes and resize textarea
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newText = e.target.value;
    setText(newText);

    // Resize textarea
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = `${Math.min(textarea.scrollHeight, 100)}px`;
    }

    // Handle tab suggestions (now includes commands)
    handleTabSearch(newText);
  };

  // Handle tab search and suggestions (now includes commands)
  const handleTabSearch = useCallback(async (input: string) => {
    // Only check for @ symbol (unified trigger)
    const atIndex = input.lastIndexOf("@");

    if (atIndex === -1) {
      setShowTabSuggestions(false);
      return;
    }

    // Get text after @ symbol
    const afterAt = input.slice(atIndex + 1);
    if (afterAt.includes(" ")) {
      setShowTabSuggestions(false);
      return;
    }

    const searchTerm = afterAt.toLowerCase();

    try {
      // Get all command suggestions with @ prefix
      let allCommandSuggestions: Awaited<ReturnType<typeof CustomCommandService.getSuggestions>> =
        [];

      if (searchTerm === "") {
        // Show all commands when just @ is typed
        allCommandSuggestions = await CustomCommandService.getSuggestions("@", 20);
      } else {
        // Search with @ prefix when user types @something
        allCommandSuggestions = await CustomCommandService.getSuggestions(`@${searchTerm}`, 20);
      }

      // No need to remove duplicates as we only search once now
      const uniqueCommands = allCommandSuggestions;

      // Map all commands (both / and @) as snippets
      const mappedCommands: SuggestionItem[] = uniqueCommands.map((cmd) => ({
        id: cmd.id,
        command: cmd.command,
        description: cmd.description,
        type: "command" as const,
      }));

      // Get tabs
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const tabsWithTitleAndUrl = tabs.filter((tab) => tab.title && tab.url);

      const mappedTabs: SuggestionItem[] = tabsWithTitleAndUrl.map((tab) => ({
        id: tab.id!,
        title: tab.title!,
        url: tab.url!,
        favIconUrl: tab.favIconUrl,
        type: "tab" as const,
      }));

      const filteredTabs = mappedTabs.filter(
        (tab) =>
          searchTerm === "" || // Show all tabs when search term is empty (just @)
          (tab.type === "tab" &&
            (tab.title.toLowerCase().includes(searchTerm) ||
              tab.url.toLowerCase().includes(searchTerm))),
      );

      // Add integration suggestions if search matches AND integration is configured
      const suggestions: SuggestionItem[] = [];

      // Notion integration
      if (searchTerm === "" || "notion".includes(searchTerm)) {
        const isNotionConfigured = await notionSettingsStore.isConfigured();
        if (isNotionConfigured) {
          suggestions.push({
            id: "notion",
            title: "Notion",
            description: t("notion_sync_button"),
            type: "integration" as const,
          });
        }
      }

      // Combine in order: snippets (commands) first, then apps (integrations), then tabs
      const allSuggestions: SuggestionItem[] = [...mappedCommands, ...suggestions, ...filteredTabs];

      setTabSuggestions(allSuggestions);
      setShowTabSuggestions(allSuggestions.length > 0);
      setSelectedTabIndex(0);
    } catch (error) {
      console.error("Failed to get tab suggestions:", error);
      setShowTabSuggestions(false);
    }
  }, []);

  // Expose a method to set content from outside
  useEffect(() => {
    if (setContent) {
      setContent(setText);
    }
  }, [setContent]);

  // Initial resize when component mounts
  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = `${Math.min(textarea.scrollHeight, 100)}px`;
    }
  }, []);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (text.trim()) {
        onSendMessage(text, mode, selectedTabs);
        setText("");
        // Always clear selection after sending
        setSelectedTabs([]);
      }
    },
    [text, onSendMessage, mode, selectedTabs],
  );

  // Handle suggestion selection (tabs, integrations, and commands)
  const handleTabSelect = useCallback(
    (item: SuggestionItem) => {
      // Handle command suggestions - directly send the command
      if (item.type === "command") {
        setShowTabSuggestions(false);
        // Directly send the command, similar to QuickStart
        onSendMessage(item.command.trim(), mode);
        setText(""); // Clear the input including the @ character
        // Trigger scroll after sending command
        if (onMessageSent) {
          // Use setTimeout to ensure message is added before scrolling
          setTimeout(() => onMessageSent(), 100);
        }
        return;
      }

      // Handle integration suggestions - insert @integration_id text
      if (item.type === "integration") {
        const atIndex = text.lastIndexOf("@");
        if (atIndex !== -1) {
          const beforeAt = text.slice(0, atIndex);
          const afterAt = text.slice(atIndex);
          const spaceIndex = afterAt.indexOf(" ");
          const afterMention = spaceIndex === -1 ? "" : afterAt.slice(spaceIndex);
          setText(`${beforeAt}@${item.id}${afterMention}`);
        }

        setShowTabSuggestions(false);
        textareaRef.current?.focus();
        return;
      }

      // For regular tabs, add to selected tabs array (append, don't replace)
      setSelectedTabs((prev) => [...prev, item as TabReference & { type: "tab" }]);

      // Remove the @ mention from text (simple approach)
      const atIndex = text.lastIndexOf("@");
      if (atIndex !== -1) {
        const beforeAt = text.slice(0, atIndex);
        const afterAt = text.slice(atIndex);
        const spaceIndex = afterAt.indexOf(" ");
        const newText = beforeAt + (spaceIndex === -1 ? "" : afterAt.slice(spaceIndex));
        setText(newText);
      }

      setShowTabSuggestions(false);
      textareaRef.current?.focus();
    },
    [text, onSendMessage, mode, onMessageSent],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      // Handle suggestions navigation (tabs, integrations, and commands)
      if (showTabSuggestions && tabSuggestions.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setSelectedTabIndex((prev) => (prev < tabSuggestions.length - 1 ? prev + 1 : 0));
          return;
        }

        if (e.key === "ArrowUp") {
          e.preventDefault();
          setSelectedTabIndex((prev) => (prev > 0 ? prev - 1 : tabSuggestions.length - 1));
          return;
        }

        if (e.key === "Tab" || e.key === "Enter") {
          e.preventDefault();
          const selectedItem = tabSuggestions[selectedTabIndex];
          if (selectedItem) {
            handleTabSelect(selectedItem);
          }
          return;
        }

        if (e.key === "Escape") {
          e.preventDefault();
          setShowTabSuggestions(false);
          return;
        }
      }

      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault();
        handleSubmit(e);
      }
    },
    [handleSubmit, showTabSuggestions, tabSuggestions, selectedTabIndex, handleTabSelect],
  );

  const handleReplay = useCallback(() => {
    if (historicalSessionId && onReplay) {
      onReplay(historicalSessionId);
    }
  }, [historicalSessionId, onReplay]);

  // Handle tab removal
  const handleTabRemove = useCallback((tabId: number) => {
    setSelectedTabs((prev) => prev.filter((t) => t.id !== tabId));
  }, []);

  return (
    <>
      <TabSuggestions
        suggestions={tabSuggestions}
        selectedIndex={selectedTabIndex}
        onSelect={handleTabSelect}
        visible={showTabSuggestions}
        isDarkMode={isDarkMode}
      />
      <form
        onSubmit={handleSubmit}
        className={`relative overflow-hidden rounded-b-lg border transition-colors ${isInputDisabled ? "cursor-not-allowed" : "focus-within:border-sky-400 hover:border-sky-400"} ${isDarkMode ? "border-slate-700" : ""}`}
        aria-label={t("chat_input_form")}
      >
        <div className="relative flex flex-col">
          {/* Selected tabs display */}
          {selectedTabs.length > 0 && (
            <div
              className={`flex flex-wrap gap-1 p-2 border-b ${
                isDarkMode ? "border-slate-700" : "border-gray-200"
              }`}
            >
              {selectedTabs.map((tab) => (
                <TabPill
                  key={tab.id}
                  tab={tab}
                  onRemove={() => handleTabRemove(tab.id)}
                  isDarkMode={isDarkMode}
                />
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={text}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            disabled={isInputDisabled}
            aria-disabled={isInputDisabled}
            rows={3}
            className={`w-full resize-none border-none p-2 focus:outline-none font-normal text-base ${
              isInputDisabled
                ? isDarkMode
                  ? "cursor-not-allowed bg-slate-800 text-gray-400"
                  : "cursor-not-allowed bg-gray-100 text-gray-500"
                : isDarkMode
                  ? "bg-slate-800 text-gray-200"
                  : "bg-white"
            }`}
            placeholder={placeholder || t("chat_input_placeholder")}
            aria-label={t("chat_input_editor")}
          />

          <div
            className={`flex items-center justify-between p-2  ${
              isInputDisabled
                ? isDarkMode
                  ? "bg-slate-800"
                  : "bg-gray-100"
                : isDarkMode
                  ? "bg-slate-800"
                  : "bg-white"
            }`}
          >
            <div className="flex items-center gap-2 font-normal">
              {onModeChange && (
                <Select
                  value={mode}
                  onValueChange={(value) => onModeChange(value as Mode)}
                  disabled={isInputDisabled}
                >
                  <SelectTrigger
                    aria-label="Select mode"
                    className={`w-[100px] rounded-md border-none ${modeSelectTriggerClassName}`}
                    size="sm"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={modeSelectContentClassName}>
                    <SelectItem value="ask" className={modeSelectItemClassName}>
                      Ask
                    </SelectItem>
                    <SelectItem value="agent" className={modeSelectItemClassName}>
                      Agent
                    </SelectItem>
                    <SelectItem value="scraper" className={modeSelectItemClassName}>
                      Scraper
                    </SelectItem>
                  </SelectContent>
                </Select>
              )}

              {/* Microphone Button - Hidden */}
              {false && onMicClick && (
                <Button
                  className="font-normal"
                  size="sm"
                  onClick={onMicClick}
                  disabled={isInputDisabled || isProcessingSpeech}
                  aria-label={
                    isProcessingSpeech
                      ? t("chat_stt_processing")
                      : isRecording
                        ? t("chat_stt_recording_stop")
                        : t("chat_stt_input_start")
                  }
                >
                  {isProcessingSpeech ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Mic className={`size-4 ${isRecording ? "animate-pulse" : ""}`} />
                  )}
                </Button>
              )}
            </div>

            {showStopButton ? (
              <Button
                size="sm"
                className="font-normal disabled:bg-sky-300 bg-sky-500"
                onClick={onStopTask}
              >
                {t("chat_buttons_stop")}
              </Button>
            ) : historicalSessionId ? (
              <Button
                size="sm"
                className="font-normal disabled:bg-sky-300 bg-sky-500"
                onClick={handleReplay}
                disabled={!historicalSessionId}
                aria-disabled={!historicalSessionId}
              >
                {t("chat_buttons_replay")}
              </Button>
            ) : (
              <Button
                type="submit"
                size="sm"
                className="font-normal disabled:bg-sky-300 bg-sky-500 disabled:cursor-not-allowed"
                disabled={isSendButtonDisabled}
                aria-disabled={isSendButtonDisabled}
              >
                {isGeneratingAnswer ? (
                  <div className="flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    <span>Thinking...</span>
                  </div>
                ) : (
                  t("chat_buttons_send")
                )}
              </Button>
            )}
          </div>
        </div>
      </form>
    </>
  );
}
