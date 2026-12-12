import { useCallback, useEffect, useRef, useState } from "react";

import {
  checkTotalSize,
  readAttachment,
  type Attachment
} from "../lib/attachments";
import { errorText } from "../lib/errors";
import type { Notice } from "./notice-toast";
import { useFileDrop } from "./use-file-drop";

/**
 * The files waiting to go with the next message: picked, pasted, taken as
 * a photo or dropped anywhere on the page. `dragging` is true while files
 * are held over the window.
 */
export function useAttachments(onNotice: (notice: Notice) => void) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  const attach = async (
    files: File[],
    prepare = (file: File): Promise<File> => Promise.resolve(file)
  ) => {
    try {
      const added = await Promise.all(
        files.map(async (f) => readAttachment(await prepare(f)))
      );
      const next = [...attachments, ...added];
      checkTotalSize(next);
      setAttachments(next);
    } catch (e) {
      onNotice({ icon: "⚠️", title: "Can't attach", text: errorText(e) });
    }
  };
  // The drop listener stays put; it calls whichever attach is current.
  const attachRef = useRef(attach);
  useEffect(() => {
    attachRef.current = attach;
  });
  const dragging = useFileDrop(
    useCallback((files: File[]) => void attachRef.current(files), [])
  );

  return { attachments, setAttachments, attach, dragging };
}
