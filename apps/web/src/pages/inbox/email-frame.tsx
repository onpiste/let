import { useEffect, useRef, useState } from "react";

/**
 * `allow-same-origin` lets this page measure the email; it is only safe
 * because `allow-scripts` is never given with it, so nothing in the email
 * can run. Links open in a new tab.
 */
const SANDBOX = "allow-same-origin";
const LINKS = "allow-popups allow-popups-to-escape-sandbox";

/** Room for a horizontal scrollbar under an email wider than the frame. */
const SCROLLBAR = 16;

/** The link a click in the frame landed on, if any. */
function linkAt(event: MouseEvent) {
  // The frame has its own `Element`, so `instanceof` can't tell; a click's
  // target is always one.
  const target = event.target as Element | null;
  return target?.closest("a")?.href;
}

/**
 * An email's page from the server, as tall as its content. A link in mail
 * from an unknown sender shows its real address first: the sandbox opens
 * none of them, so only the confirmed `window.open` here can. Mirrors
 * `EmailWebView.swift`.
 */
export function EmailFrame({
  html,
  title,
  trusted
}: {
  html: string;
  title: string;
  trusted: boolean;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const page = ref.current?.contentDocument;
    if (!loaded || !page) return;
    const measure = () => {
      const { scrollWidth, clientWidth } = page.documentElement;
      const extra = scrollWidth > clientWidth ? SCROLLBAR : 0;
      setHeight(page.body.offsetHeight + extra);
    };
    const confirmLink = (event: MouseEvent) => {
      const href = linkAt(event);
      if (!href) return;
      event.preventDefault();
      if (confirm(`Unknown sender. Open this link?\n\n${href}`)) {
        window.open(href, "_blank", "noopener,noreferrer");
      }
    };
    const observer = new ResizeObserver(measure);
    observer.observe(page.body);
    measure();
    if (!trusted) page.addEventListener("click", confirmLink);
    return () => {
      observer.disconnect();
      page.removeEventListener("click", confirmLink);
    };
  }, [loaded, trusted]);

  return (
    <iframe
      ref={ref}
      className="email-frame"
      title={title || "Email"}
      style={{ height }}
      srcDoc={html}
      sandbox={trusted ? `${SANDBOX} ${LINKS}` : SANDBOX}
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
    />
  );
}
