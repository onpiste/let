import { X } from "lucide-react";
import { useEffect, useState } from "react";

export interface ToastProps {
  message: string;
  type: "success" | "error" | "info";
  duration?: number;
  onClose: () => void;
  isDarkMode?: boolean;
}

export default function Toast({
  message,
  type,
  duration = 3000,
  onClose,
  isDarkMode = false,
}: ToastProps) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onClose, 300); // Wait for fade out animation
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  const handleClose = () => {
    setIsVisible(false);
    setTimeout(onClose, 300);
  };

  const getToastStyles = () => {
    const baseStyles =
      "relative z-50 max-w-xs p-2.5 rounded-md shadow-lg transition-all duration-300 transform";

    if (!isVisible) {
      return `${baseStyles} translate-x-full opacity-0`;
    }

    const typeStyles = {
      success: isDarkMode
        ? "bg-green-800 text-green-100 border border-green-700"
        : "bg-green-50 text-green-800 border border-green-200",
      error: isDarkMode
        ? "bg-red-800 text-red-100 border border-red-700"
        : "bg-red-50 text-red-800 border border-red-200",
      info: isDarkMode
        ? "bg-blue-800 text-blue-100 border border-blue-700"
        : "bg-blue-50 text-blue-800 border border-blue-200",
    };

    return `${baseStyles} translate-x-0 opacity-100 ${typeStyles[type]}`;
  };

  const getIcon = () => {
    switch (type) {
      case "success":
        return "✓";
      case "error":
        return "✕";
      case "info":
        return "ℹ";
      default:
        return "ℹ";
    }
  };

  return (
    <div className={getToastStyles()} role="status" aria-live="polite">
      <div className="flex items-center gap-1.5">
        <span className="text-sm font-semibold flex-shrink-0">{getIcon()}</span>
        <span className="text-xs font-medium flex-1 break-words">{message}</span>
        <button
          type="button"
          onClick={handleClose}
          className={`flex-shrink-0 ml-1 p-0.5 rounded hover:opacity-70 transition-opacity ${
            isDarkMode ? "text-gray-300 hover:bg-gray-700" : "text-gray-500 hover:bg-gray-200"
          }`}
          aria-label="Close notification"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

// Hook for managing toast state
export function useToast() {
  const [toasts, setToasts] = useState<
    Array<{
      id: string;
      message: string;
      type: "success" | "error" | "info";
      duration?: number;
    }>
  >([]);

  const addToast = (
    message: string,
    type: "success" | "error" | "info" = "info",
    duration?: number,
  ) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type, duration }]);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  };

  const ToastContainer = ({ isDarkMode = false }: { isDarkMode?: boolean }) => (
    <div className="fixed top-2 right-2 z-50 space-y-1.5 pointer-events-none">
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <Toast
            message={toast.message}
            type={toast.type}
            duration={toast.duration}
            onClose={() => removeToast(toast.id)}
            isDarkMode={isDarkMode}
          />
        </div>
      ))}
    </div>
  );

  return {
    addToast,
    ToastContainer,
  };
}
