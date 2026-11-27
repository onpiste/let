import useDarkMode from "../hooks/useDarkMode";
import type { Mode } from "../types/mode";
import type { TabReference } from "../types/tab";
import ChatInput from "./ChatInput";
import ContextStatusBar from "./ContextStatusBar";

type Props = {
  currentTab?: TabReference;
  onSendMessage: (text: string, mode: Mode, selectedTabs?: TabReference[]) => Promise<void>;
  onStopTask: () => void;
  onDownloadTranscript?: () => Promise<void> | void;
  onMicClick: () => Promise<void> | void;
  isRecording: boolean;
  isProcessingSpeech: boolean;
  disabled: boolean;
  showStopButton: boolean;
  showDownloadTranscript?: boolean;
  isDownloadingTranscript?: boolean;
  setInputContent: (setter: (text: string) => void) => void;
  historicalSessionId: string | null;
  onReplay: (historySessionId: string) => Promise<void>;
  mode: Mode;
  onModeChange: (m: Mode) => void;
  isGeneratingAnswer: boolean;
  onMessageSent?: () => void;
  onRemoveContext?: () => void;
};

export default function ChatControls({
  currentTab,
  onSendMessage,
  onStopTask,
  onDownloadTranscript,
  onMicClick,
  isRecording,
  isProcessingSpeech,
  disabled,
  showStopButton,
  showDownloadTranscript = false,
  isDownloadingTranscript = false,
  setInputContent,
  historicalSessionId,
  onReplay,
  mode,
  onModeChange,
  isGeneratingAnswer,
  onMessageSent,
  onRemoveContext,
}: Props) {
  const isDarkMode = useDarkMode();

  return (
    <div className={`${isDarkMode ? "border-sky-900" : "border-sky-100"} p-3 pt-0 shadow-sm`}>
      <ContextStatusBar
        currentTab={currentTab}
        isDarkMode={isDarkMode}
        showDownloadTranscript={showDownloadTranscript}
        isDownloadingTranscript={isDownloadingTranscript}
        onDownloadTranscript={onDownloadTranscript}
        onRemove={onRemoveContext}
      />
      <ChatInput
        onSendMessage={onSendMessage}
        onStopTask={onStopTask}
        onMicClick={onMicClick}
        isRecording={isRecording}
        isProcessingSpeech={isProcessingSpeech}
        disabled={disabled}
        showStopButton={showStopButton}
        setContent={setInputContent}
        isDarkMode={isDarkMode}
        historicalSessionId={historicalSessionId}
        onReplay={onReplay}
        mode={mode}
        onModeChange={onModeChange}
        isGeneratingAnswer={isGeneratingAnswer}
        onMessageSent={onMessageSent}
      />
    </div>
  );
}
