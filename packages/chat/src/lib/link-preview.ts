import { useEffect, useState } from "react";

import { LINK_PREVIEW_ROUTE, type LinkPreview } from "@runlet/shared";

import { tracedFetch } from "./dev-log";

/** One lookup per link for the page's life; the Worker caches it too. */
const previews = new Map<string, Promise<LinkPreview | null>>();

async function fetchPreview(link: string): Promise<LinkPreview | null> {
  try {
    const res = await tracedFetch(
      `${LINK_PREVIEW_ROUTE}?url=${encodeURIComponent(link)}`
    );
    // Trust boundary: the Worker's JSON response; 204 means no card.
    return res.status === 200 ? ((await res.json()) as LinkPreview) : null;
  } catch {
    // Offline or the site failed: the link stays a plain link.
    previews.delete(link);
    return null;
  }
}

function loadPreview(link: string) {
  let pending = previews.get(link);
  if (!pending) {
    pending = fetchPreview(link);
    previews.set(link, pending);
  }
  return pending;
}

/** The preview of `link`, or null while loading and when there is none. */
export function useLinkPreview(link: string) {
  const [preview, setPreview] = useState<LinkPreview | null>(null);
  useEffect(() => {
    let live = true;
    void loadPreview(link).then((found) => {
      if (live) setPreview(found);
    });
    return () => {
      live = false;
    };
  }, [link]);
  return preview;
}
