import { useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";

import { ImageViewer } from "./image-viewer";

/**
 * An image in a reply's Markdown (MarkdownImage.swift): fitted to the
 * column, and a click opens it full size in the same viewer as attachments.
 * Replaces Streamdown's own image, which has no viewer.
 */
export function MarkdownImage({ src, alt }: ComponentProps<"img">) {
  const [viewing, setViewing] = useState(false);
  if (typeof src !== "string" || src === "") {
    return null;
  }
  return (
    <>
      <button
        type="button"
        className="markdown-image"
        aria-label={alt ? `Open ${alt}` : "Open image"}
        onClick={() => setViewing(true)}
      >
        <img src={src} alt={alt ?? ""} loading="lazy" />
      </button>
      {/* Portalled: the image sits inside a <p>, which can't hold a <dialog>. */}
      {viewing &&
        createPortal(
          <ImageViewer
            src={src}
            name={alt ?? ""}
            onClose={() => setViewing(false)}
          />,
          document.body
        )}
    </>
  );
}
