"use client";

// The "i" beside a record's name or a section's heading. A real button, so a keyboard reaches
// it: its note opens on hover and on focus (in CSS), a press opens it on a touch screen, and
// Escape puts it away. The note is the button's description, so a screen reader reads it.

import { type ReactElement, useId, useState } from "react";
import { InfoMark } from "./icons";

export interface TipProps {
  /** What the note is about: "SPF", "Needs action". */
  about: string;
  children: string;
}

export function Tip({ about, children }: TipProps): ReactElement {
  const id = useId();
  // null: CSS decides (hover, focus). true: pressed open. false: put away with Escape.
  const [open, setOpen] = useState<boolean | null>(null);
  return (
    <>
      <button
        type="button"
        className="tip"
        aria-label={`About ${about}`}
        aria-describedby={id}
        data-open={open === null ? undefined : String(open)}
        onClick={(event) => {
          // The row the button sits in opens on a press: this press is for the note alone.
          event.stopPropagation();
          setOpen((was) => (was === true ? false : true));
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
          }
        }}
        onBlur={() => setOpen(null)}
        onMouseLeave={() => setOpen((was) => (was === false ? null : was))}
      >
        <InfoMark />
      </button>
      <span id={id} role="tooltip" className="tip-note">
        {children}
      </span>
    </>
  );
}
