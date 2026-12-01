// The icons, drawn inline in the colour of the text they sit beside. The state marks carry a
// shape as well as a colour (a tick, a "?", a "!", a dashed ring), so they survive colour
// blindness; each says its state to a screen reader. The rest are decoration and are hidden.

import type { ReactElement } from "react";

/** Fine, needs confirming, needs fixing; a model's suggestion; and the two states of a lookup. */
export type MarkState = "ok" | "confirm" | "fix" | "note" | "running" | "pending";

const MARK_LABEL: Record<"ok" | "confirm" | "fix" | "note", string> = {
  ok: "Fine",
  confirm: "To confirm",
  fix: "To fix",
  note: "Suggestion",
};

export interface StateMarkProps {
  state: MarkState;
  /** 20 beside a row, 18 in a tile or a heading. */
  size?: 18 | 20;
  /** Its own words for a screen reader, when the default is not what it means here. */
  label?: string;
}

export function StateMark({ state, size = 20, label }: StateMarkProps): ReactElement {
  if (state === "running") {
    return <span className="pulse-dot" role="img" aria-label={label ?? "Looking up"} />;
  }
  if (state === "pending") {
    return (
      <svg
        role="img"
        aria-label={label ?? "Waiting"}
        width={size}
        height={size}
        viewBox="0 0 24 24"
      >
        <circle cx="12" cy="12" r="5" fill="none" stroke="var(--ink-4)" strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg
      role="img"
      aria-label={label ?? MARK_LABEL[state]}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="flex-none"
    >
      {state === "ok" ? (
        <>
          <circle cx="12" cy="12" r="12" fill="var(--ok-wash)" />
          <path
            d="M7.4 12.4l3.1 3.1 6.1-6.4"
            fill="none"
            stroke="var(--ok)"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : state === "confirm" ? (
        <>
          <circle cx="12" cy="12" r="12" fill="var(--notice-wash)" />
          <path
            d="M9.4 9.6a2.7 2.7 0 1 1 3.9 2.4c-.8.4-1.3 1-1.3 1.9"
            fill="none"
            stroke="var(--notice)"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <circle cx="12" cy="17.1" r="1.15" fill="var(--notice)" />
        </>
      ) : state === "fix" ? (
        <>
          <circle cx="12" cy="12" r="12" fill="var(--error-wash)" />
          <path
            d="M12 6.8v6.4"
            fill="none"
            stroke="var(--error)"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="12" cy="16.9" r="1.25" fill="var(--error)" />
        </>
      ) : (
        <>
          <circle
            cx="12"
            cy="12"
            r="11.25"
            fill="none"
            stroke="var(--ink-3)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <circle cx="12" cy="12" r="2.2" fill="var(--ink-2)" />
        </>
      )}
    </svg>
  );
}

/** Points right; a row that opens turns it down. */
export function Chevron({ open }: { open?: boolean }): ReactElement {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 18 18"
      className="row-chevron flex-none"
      data-open={open ? "true" : undefined}
    >
      <path
        d="M6.5 3.5L12 9l-5.5 5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BackChevron(): ReactElement {
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 18 18">
      <path
        d="M11.5 3.5L6 9l5.5 5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function InfoMark(): ReactElement {
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 7.2v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="4.8" r="0.95" fill="currentColor" />
    </svg>
  );
}

/**
 * The wordmark's tile: a "d" with a green dot, on off-white. The same drawing as app/icon.svg,
 * at 18. It keeps its own colours in both themes. On the light page the tile is the page's own
 * colour, so a one-pixel line marks its edge there (`--logo-edge`, which dark leaves clear).
 */
export function LogoMark(): ReactElement {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 18 18"
      className="flex-none"
    >
      <g transform="scale(0.28125)">
        <rect width="64" height="64" rx="16" fill="#F6F6F4" />
        <g transform="translate(5.6 5.6) scale(1.1)">
          <circle cx="19" cy="27" r="8.5" stroke="#1E1F21" strokeWidth="5.5" fill="none" />
          <path d="M30.2 9v27" stroke="#1E1F21" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="40" cy="33" r="4.8" fill="#1B7B53" />
        </g>
      </g>
      <rect x="0.5" y="0.5" width="17" height="17" rx="4" fill="none" stroke="var(--logo-edge)" />
    </svg>
  );
}

export function Moon(): ReactElement {
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16">
      <path
        d="M13.6 9.6A5.9 5.9 0 0 1 6.4 2.4a5.9 5.9 0 1 0 7.2 7.2z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Sun(): ReactElement {
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M3.2 12.8l1.1-1.1M11.7 4.3l1.1-1.1"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
