import type React from "react";

interface MiddleTruncateProps {
  text: string;
  frontChars?: number;
  backChars?: number;
  maxLength?: number;
  className?: string;
}

export const MiddleTruncate: React.FC<MiddleTruncateProps> = ({
  text,
  frontChars = 10,
  backChars = 10,
  maxLength,
  className = "",
}) => {
  const truncateMiddle = (text: string): string => {
    // If maxLength is provided, calculate frontChars and backChars based on maxLength
    if (maxLength) {
      const ellipsisLength = 3; // Length of '...'
      const availableChars = maxLength - ellipsisLength;

      if (availableChars <= 0) {
        return "...";
      }

      frontChars = Math.ceil(availableChars / 2);
      backChars = Math.floor(availableChars / 2);
    }

    // If text length is less than or equal to the sum of front and back chars, return the full text
    if (text.length <= frontChars + backChars) {
      return text;
    }

    // Extract front and back parts with ellipsis in between
    const frontPart = text.substring(0, frontChars);
    const backPart = text.substring(text.length - backChars);

    return `${frontPart}...${backPart}`;
  };

  return (
    <div className={className} title={text}>
      {truncateMiddle(text)}
    </div>
  );
};
