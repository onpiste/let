import { t } from "@onpiste/i18n";
import { type Message, submitGeneralFeedback } from "@onpiste/storage";
import { Loader2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

interface FeedbackDialogProps {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string;
  messages: Message[];
  currentUrl: string;
  isDarkMode?: boolean;
  onToast?: (message: string, type: "success" | "error" | "info") => void;
}

export default function FeedbackDialog({
  isOpen,
  onClose,
  sessionId,
  messages,
  currentUrl,
  isDarkMode = false,
  onToast,
}: FeedbackDialogProps) {
  const [feedback, setFeedback] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<"idle" | "success" | "error">("idle");

  const handleClose = useCallback(() => {
    if (!isSubmitting) {
      setFeedback("");
      setSubmitStatus("idle");
      onClose();
    }
  }, [isSubmitting, onClose]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };

    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    } else {
      window.removeEventListener("keydown", handleKeyDown);
    }

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, handleClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedback.trim()) {
      return;
    }

    setIsSubmitting(true);
    setSubmitStatus("idle");

    try {
      const result = await submitGeneralFeedback(feedback.trim(), sessionId, messages, currentUrl);

      if (result.success) {
        setSubmitStatus("success");
        onToast?.(t("feedback_dialog_success"), "success");
        setFeedback("");
        // Close dialog after 2 seconds
        setTimeout(() => {
          onClose();
          setSubmitStatus("idle");
        }, 2000);
      } else {
        setSubmitStatus("error");
        onToast?.(t("feedback_dialog_fail"), "error");
      }
    } catch (error) {
      console.error("Failed to submit feedback:", error);
      setSubmitStatus("error");
      onToast?.(t("feedback_dialog_fail"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black bg-opacity-50" onClick={handleClose} />

      {/* Modal */}
      <div
        className={`relative w-full max-w-md mx-4 rounded-lg shadow-xl ${
          isDarkMode ? "bg-slate-800" : "bg-white"
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between p-4 border-b ${
            isDarkMode ? "border-slate-700" : "border-gray-200"
          }`}
        >
          <h3 className={`text-lg  ${isDarkMode ? "text-gray-200" : "text-gray-900"}`}>
            {t("feedback_dialog_title")}
          </h3>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className={`p-1 rounded-md transition-colors ${
              isDarkMode
                ? "text-gray-400 hover:text-gray-200 hover:bg-slate-700"
                : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
            } ${isSubmitting ? "cursor-not-allowed opacity-50" : ""}`}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-4">
          <div className="mb-4">
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder={t("feedback_dialog_placeholder")}
              rows={4}
              disabled={isSubmitting}
              className={`w-full p-3 rounded-md border resize-none focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                isDarkMode
                  ? "bg-slate-700 border-slate-600 text-gray-200 placeholder-gray-400"
                  : "bg-white border-gray-300 text-gray-900 placeholder-gray-500"
              } ${isSubmitting ? "cursor-not-allowed opacity-50" : ""}`}
            />
          </div>

          {/* Status Messages */}
          {submitStatus === "success" && (
            <div className="mb-4 p-3 rounded-md bg-green-100 text-green-800 text-sm">
              {t("feedback_dialog_success")}
            </div>
          )}

          {submitStatus === "error" && (
            <div className="mb-4 p-3 rounded-md bg-red-100 text-red-800 text-sm">
              {t("feedback_dialog_fail")}
            </div>
          )}

          {/* Buttons */}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className={`px-4 py-2 rounded-md font-medium transition-colors ${
                isDarkMode
                  ? "bg-slate-700 text-gray-200 hover:bg-slate-600"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
              } ${isSubmitting ? "cursor-not-allowed opacity-50" : ""}`}
            >
              {t("feedback_dialog_cancel")}
            </button>

            <button
              type="submit"
              disabled={!feedback.trim() || isSubmitting}
              className={`px-4 py-2 rounded-md font-medium transition-colors flex items-center gap-2 ${
                !feedback.trim() || isSubmitting
                  ? "cursor-not-allowed opacity-50 bg-gray-400 text-white"
                  : "bg-sky-500 text-white hover:bg-sky-600"
              }`}
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {t("feedback_dialog_submit")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
