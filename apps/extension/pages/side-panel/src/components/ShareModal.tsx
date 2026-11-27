import type { Message } from "@onpiste/storage";
import { Actors } from "@onpiste/storage";
import { Button } from "@workspace/ui/components/button";
import { Copy, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BsTwitterX } from "react-icons/bs";
import { FaLinkedin, FaReddit } from "react-icons/fa";
import MarkdownRenderer from "./MarkdownRenderer";

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  messages: Message[];
  onToast?: (message: string, type: "success" | "error" | "info") => void;
  isDarkMode?: boolean;
  onGenerateImage?: (contentRef: React.RefObject<HTMLDivElement | null>) => Promise<void>;
}

export function ShareModal({
  isOpen,
  onClose,
  messages,
  onToast,
  isDarkMode = false,
  onGenerateImage,
}: ShareModalProps) {
  const [_copied, setCopied] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const imageContainerRef = useRef<HTMLDivElement>(null);
  const shareIconButtonClassName = isDarkMode
    ? "text-slate-200 hover:bg-slate-700 hover:text-white"
    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900";

  // Extract all questions and answers
  const getShareContent = () => {
    if (messages.length === 0) {
      return { question: "", answer: "" };
    }

    // Get all user messages (questions)
    const userMessages = messages.filter((m) => m.actor === Actors.USER);
    // Get all system/agent messages (answers), excluding metrics messages
    const systemMessages = messages.filter((m) => m.actor !== Actors.USER && m.type !== "metrics");

    // Combine all questions and answers
    const question = userMessages.map((m) => m.content).join("\n\n");
    const answer = systemMessages.map((m) => m.content).join("\n\n");

    return {
      question: question || "",
      answer: answer || "",
    };
  };

  const { question, answer } = getShareContent();

  // Close on Escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen || (!question && !answer)) {
    return null;
  }

  const handleCopyLink = async () => {
    try {
      // Create a shareable link (you can customize this)
      const shareText = question ? `${question}\n\n${answer}` : answer;
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      onToast?.("Link copied to clipboard", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
      onToast?.("Failed to copy link", "error");
    }
  };

  const handleShare = (platform: "x" | "linkedin" | "reddit") => {
    const shareText = question ? `${question}\n\n${answer}` : answer;
    const encodedText = encodeURIComponent(shareText.substring(0, 200)); // Limit length
    const encodedUrl = encodeURIComponent("https://onpiste.work"); // Your website URL

    let url = "";
    switch (platform) {
      case "x":
        url = `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`;
        break;
      case "linkedin":
        // LinkedIn share URL - using share-offsite endpoint
        url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`;
        break;
      case "reddit":
        // Reddit requires www subdomain and proper parameter format
        url = `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedText}`;
        break;
    }

    if (url) {
      try {
        window.open(url, "_blank", "width=600,height=400");
      } catch (error) {
        console.error(`Failed to open ${platform} share window:`, error);
        onToast?.(`Failed to open ${platform} share window`, "error");
      }
    }
  };

  const handleDownloadImage = async () => {
    if (onGenerateImage && imageContainerRef.current) {
      await onGenerateImage(imageContainerRef);
    }
  };

  return (
    <>
      {/* Hidden container for image generation - includes all branding elements */}
      {/* This container is always rendered but positioned off-screen for image capture */}
      <div
        ref={imageContainerRef}
        className="fixed left-0 top-0 pointer-events-none"
        style={{ width: "800px", opacity: 0, zIndex: -1 }}
      >
        <div
          className={`rounded-2xl border-2 shadow-xl ${
            isDarkMode ? "bg-gray-900 border-gray-700" : "bg-white border-gray-200"
          }`}
        >
          {/* Header with logo and URL */}
          <div className={`p-4 border-b ${isDarkMode ? "border-gray-700" : "border-gray-200"}`}>
            <div className="flex items-center justify-between">
              <a
                href="https://onpiste.work"
                className={`text-sm font-medium ${
                  isDarkMode ? "text-gray-400" : "text-gray-500"
                } hover:underline`}
              >
                onpiste.work
              </a>
            </div>
          </div>

          {/* Content */}
          <div className={`p-8 ${isDarkMode ? "bg-gray-900" : "bg-white"}`}>
            {/* Questions and Answers - Show all together */}
            {question && (
              <div className="mb-6">
                <div
                  className={`text-base  mb-3 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  Questions
                </div>
                <div
                  className={`p-5 rounded-lg border ${
                    isDarkMode
                      ? "bg-gray-800 text-gray-200 border-gray-700"
                      : "bg-gray-50 text-gray-900 border-gray-200"
                  }`}
                >
                  <div className="prose prose-base max-w-none">
                    <MarkdownRenderer content={question} isDarkMode={isDarkMode} />
                  </div>
                </div>
              </div>
            )}

            {answer && (
              <div className="mb-6">
                <div
                  className={`text-base  mb-3 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  Answers
                </div>
                <div
                  className={`p-5 rounded-lg border ${
                    isDarkMode
                      ? "bg-gray-800 text-gray-200 border-gray-700"
                      : "bg-gray-50 text-gray-900 border-gray-200"
                  }`}
                >
                  <div className="prose prose-base max-w-none">
                    <MarkdownRenderer content={answer} isDarkMode={isDarkMode} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Visible modal */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
      >
        {/* Backdrop */}
        <div className="fixed inset-0 bg-black/50 " />

        {/* Modal */}
        <div
          className={`relative w-full max-w-2xl max-h-[90vh] mx-4 rounded-2xl shadow-2xl flex flex-col ${
            isDarkMode ? "bg-gray-900" : "bg-white"
          }`}
        >
          {/* Header */}
          <div className={`flex items-center justify-between pt-4 px-4`}>
            <div className="flex items-center gap-3">
              <img src="/icon-128.png" alt="OnPiste Logo" className="w-8 h-8" />
            </div>
            <button
              onClick={onClose}
              className={`p-2 rounded-lg transition-colors ${
                isDarkMode
                  ? "text-gray-400 hover:text-gray-300 hover:bg-gray-800"
                  : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
              }`}
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Content - This is what gets captured in the image */}
          <div
            ref={contentRef}
            className={`p-4 overflow-y-auto flex-1 ${isDarkMode ? "bg-gray-900" : "bg-white"}`}
          >
            {/* Questions and Answers - Show all together */}
            {question && (
              <div className="mb-6">
                <div className={`text-sm  mb-2 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}>
                  Questions
                </div>
                <div
                  className={`px-4 rounded-lg ${
                    isDarkMode ? "bg-gray-800 text-gray-200" : "bg-gray-50 text-gray-900"
                  }`}
                >
                  <div className="prose prose-sm max-w-none">
                    <MarkdownRenderer content={question} isDarkMode={isDarkMode} />
                  </div>
                </div>
              </div>
            )}

            {answer && (
              <div>
                <div className={`text-sm  mb-2 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}>
                  Answers
                </div>
                <div
                  className={`px-4 rounded-lg ${
                    isDarkMode ? "bg-gray-800 text-gray-200" : "bg-gray-50 text-gray-900"
                  }`}
                >
                  <div className="prose prose-sm max-w-none">
                    <MarkdownRenderer content={answer} isDarkMode={isDarkMode} />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer with share buttons */}
          <div
            className={`p-4 border-t ${
              isDarkMode ? "border-gray-700" : "border-gray-200"
            } flex flex-col gap-4`}
          >
            {/* Share buttons - icons only, same size */}
            <div className="flex items-center justify-center gap-3">
              {/* Copy Link */}
              <Button
                onClick={handleCopyLink}
                size="icon"
                variant="ghost"
                title="Copy link"
                className={shareIconButtonClassName}
              >
                <Copy className="w-5 h-5" />
              </Button>

              {/* X/Twitter */}
              <Button
                onClick={() => handleShare("x")}
                size="icon"
                variant="ghost"
                title="Share on X"
                className={shareIconButtonClassName}
              >
                <BsTwitterX className="w-5 h-5" />
              </Button>

              {/* LinkedIn */}
              <Button
                onClick={() => handleShare("linkedin")}
                size="icon"
                variant="ghost"
                title="Share on LinkedIn"
                className={shareIconButtonClassName}
              >
                <FaLinkedin className="w-5 h-5" />
              </Button>

              {/* Reddit */}
              <Button
                onClick={() => handleShare("reddit")}
                size="icon"
                variant="ghost"
                title="Share on Reddit"
                className={shareIconButtonClassName}
              >
                <FaReddit className="w-5 h-5" />
              </Button>

              <button
                onClick={handleDownloadImage}
                className={`w-full py-2 px-4 rounded-lg font-medium transition-colors ${
                  isDarkMode
                    ? "bg-blue-600 hover:bg-blue-700 text-white"
                    : "bg-blue-600 hover:bg-blue-700 text-white"
                }`}
              >
                Download
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
