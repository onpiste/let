type Tab = "chat" | "feed";

const LABELS: Record<Tab, string> = { chat: "Chat", feed: "Feed" };

/**
 * The switch between the app's two main pages, in the middle of the top
 * bar. A dot marks new stories in the feed. Mirrors `MainTabs.swift`.
 */
export function MainTabs({
  page,
  unseen,
  onSwitch
}: {
  /** The page being shown. */
  page: Tab;
  unseen: number;
  /** Goes to the other page. */
  onSwitch: () => void;
}) {
  return (
    <nav className="segmented main-tabs" aria-label="Main">
      {(["chat", "feed"] as const).map((tab) => {
        const dot = tab === "feed" && page !== "feed" && unseen > 0;
        return (
          <button
            key={tab}
            type="button"
            className={tab === page ? "on" : ""}
            aria-current={tab === page ? "page" : undefined}
            aria-label={dot ? `Feed, ${unseen} new` : undefined}
            onClick={() => {
              if (tab !== page) onSwitch();
            }}
          >
            {LABELS[tab]}
            {dot && <span className="unseen" />}
          </button>
        );
      })}
    </nav>
  );
}
