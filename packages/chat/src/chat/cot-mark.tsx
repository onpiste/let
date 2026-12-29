import { useId } from "react";

/**
 * Cot's four-point spark in the accent gradient, shown over the new-chat
 * greeting and as the default avatar. CotMark in EmptyStateView.swift draws the same shape.
 */
export function CotMark({
  size = 44,
  className = "home-mark"
}: {
  size?: number;
  className?: string;
}) {
  // Two marks on one page (side panel and web) must not share a gradient id.
  const id = useId();
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {/* stopColor as a style: SVG attributes don't read CSS variables. */}
      <defs>
        <linearGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          x1="3"
          y1="3"
          x2="21"
          y2="21"
        >
          <stop offset="0" style={{ stopColor: "var(--glow-1)" }} />
          <stop offset="0.5" style={{ stopColor: "var(--glow-2)" }} />
          <stop offset="1" style={{ stopColor: "var(--glow-3)" }} />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        d="M12 1c.6 5.6 5.4 10.4 11 11-5.6.6-10.4 5.4-11 11-.6-5.6-5.4-10.4-11-11C6.6 11.4 11.4 6.6 12 1Z"
      />
    </svg>
  );
}
