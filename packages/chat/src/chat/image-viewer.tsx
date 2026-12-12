import { useEffect, useRef } from "react";

import { X } from "../components/icons";

/**
 * An attached image at full size over the page (ImageViewer.swift). A
 * native modal dialog, so Escape closes it and focus stays inside; a click
 * anywhere closes it too.
 */
export function ImageViewer({
  src,
  name,
  onClose
}: {
  src: string;
  name: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Escape is handled natively by <dialog>
    <dialog
      ref={ref}
      className="image-viewer"
      aria-label={name}
      onClose={onClose}
      onClick={() => ref.current?.close()}
    >
      <img src={src} alt={name} />
      <button
        type="button"
        className="image-viewer-close"
        aria-label="Close"
        onClick={() => ref.current?.close()}
      >
        <X size={18} />
      </button>
    </dialog>
  );
}
