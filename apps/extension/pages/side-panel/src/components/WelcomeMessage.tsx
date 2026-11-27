import { useEffect, useState } from "react";

interface WelcomeMessageProps {
  isDarkMode?: boolean;
}

const mainTitles = [
  "Welcome to Onpiste!",
  "Unleash browser superpowers",
  "Automate your day — effortlessly",
  "Let AI guide your web journey",
];

const subtitles = [
  "Enjoy your sky-high browser experience.",
  "Start automating your web tasks with AI.",
  "Tell me what you'd like to do.",
  "Type a task below to begin.",
];

export default function WelcomeMessage({ isDarkMode = false }: WelcomeMessageProps) {
  const [titleIndex, setTitleIndex] = useState(0);
  const [subtitleIndex, setSubtitleIndex] = useState(0);

  useEffect(() => {
    const titleIdx = Math.floor(Math.random() * mainTitles.length);
    const subtitleIdx = Math.floor(Math.random() * subtitles.length);
    setTitleIndex(titleIdx);
    setSubtitleIndex(subtitleIdx);
  }, []);

  return (
    <div className="flex h-full items-center justify-center px-4">
      <div className="w-full max-w-md space-y-2 text-center">
        <h2
          className={`text-2xl font-medium tracking-tight ${
            isDarkMode ? "text-gray-200" : "text-gray-900"
          }`}
        >
          {mainTitles[titleIndex]}
        </h2>
        <p className={`text-sm font-normal ${isDarkMode ? "text-gray-500" : "text-gray-600"}`}>
          {subtitles[subtitleIndex]}
        </p>
      </div>
    </div>
  );
}
