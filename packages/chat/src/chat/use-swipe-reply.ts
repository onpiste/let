import { useEffect, useRef, type RefObject } from "react";

/** How far a message is pulled before letting go makes it the reply. */
const THRESHOLD = 56;
/** Past the threshold the message only creeps further, like a rubber band. */
const MAX = 80;

/**
 * A light pull to the right on a message, with a finger, quotes it in the
 * composer: the message follows the finger, a reply arrow fades in behind
 * it, and it springs back on release. Touch only; a mouse has the Reply
 * button. Mirrors `SwipeToReply` in SwipeToReply.swift.
 */
export function useSwipeReply(
  ref: RefObject<HTMLElement | null>,
  onReply: (() => void) | undefined
) {
  // Read at release, so a new handler doesn't re-attach the listeners.
  const reply = useRef(onReply);
  useEffect(() => {
    reply.current = onReply;
  });
  const enabled = onReply !== undefined;

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let start: { x: number; y: number } | null = null;
    // Decided on the first few pixels: a vertical move is a scroll and
    // leaves the message alone for the rest of that touch.
    let axis: "x" | "y" | null = null;
    let dx = 0;

    const set = (x: number, animate: boolean) => {
      el.style.transition = animate ? "transform 0.25s var(--ease-out)" : "";
      el.style.transform = x ? `translateX(${x}px)` : "";
      el.style.setProperty(
        "--swipe-progress",
        String(Math.min(x / THRESHOLD, 1))
      );
    };
    const down = (e: TouchEvent) => {
      const t = e.touches[0];
      if (e.touches.length !== 1 || !t) return;
      // A wide table or code block scrolls sideways under the finger; a
      // pull there is that scroll, never a reply.
      start = null;
      if (inSideScroller(e.target, el)) return;
      start = { x: t.clientX, y: t.clientY };
      axis = null;
      dx = 0;
    };
    const move = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!start || !t) return;
      const x = t.clientX - start.x;
      const y = t.clientY - start.y;
      if (!axis) {
        if (Math.hypot(x, y) < 8) return;
        axis = x > Math.abs(y) * 1.5 ? "x" : "y";
      }
      if (axis !== "x") return;
      // Hold the page still while the message is being pulled.
      e.preventDefault();
      const raw = Math.max(0, x);
      const next = raw > THRESHOLD ? THRESHOLD + (raw - THRESHOLD) / 3 : raw;
      if (dx < THRESHOLD && next >= THRESHOLD) navigator.vibrate?.(8);
      dx = Math.min(next, MAX);
      set(dx, false);
    };
    const up = () => {
      if (axis === "x" && dx >= THRESHOLD) reply.current?.();
      start = null;
      axis = null;
      dx = 0;
      set(0, true);
    };

    el.addEventListener("touchstart", down, { passive: true });
    // Not passive: a sideways pull has to stop the page from scrolling.
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", up);
    el.addEventListener("touchcancel", up);
    return () => {
      el.removeEventListener("touchstart", down);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", up);
      el.removeEventListener("touchcancel", up);
      set(0, false);
    };
  }, [ref, enabled]);
}

/** Whether `target`, up to `root`, sits in a box that scrolls sideways. */
function inSideScroller(target: EventTarget | null, root: HTMLElement) {
  for (
    let node = target instanceof Element ? target : null;
    node && node !== root;
    node = node.parentElement
  ) {
    if (node.scrollWidth <= node.clientWidth) continue;
    const { overflowX } = getComputedStyle(node);
    if (overflowX === "auto" || overflowX === "scroll") return true;
  }
  return false;
}
