"use client";

// The exact DNS record to add, in a block with a Copy button. The button copies the record's
// value and says so, on the button and in the page's live region.

import { type ReactElement, useEffect, useRef, useState } from "react";
import type { PublishRecord } from "@/lib/view/records";
import { announce } from "./announcer";

const SHOWN_FOR_MS = 1600;

export function CopyBlock({ record }: { record: PublishRecord }): ReactElement {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  async function copy(): Promise<void> {
    let next: "copied" | "failed" = "copied";
    try {
      await navigator.clipboard.writeText(record.value);
    } catch {
      next = "failed";
    }
    setState(next);
    announce(next === "copied" ? "Copied the record's value." : "Could not copy. Select the text.");
    if (timer.current) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => setState("idle"), SHOWN_FOR_MS);
  }

  return (
    <div className="copy-block">
      <div className="copy-head">
        <span>{record.heading}</span>
        <button type="button" className="btn btn-soft" onClick={() => void copy()}>
          {state === "copied" ? "Copied" : state === "failed" ? "Not copied" : "Copy"}
        </button>
      </div>
      <dl className="copy-grid">
        <dt>Type</dt>
        <dd className="t-record">{record.type}</dd>
        <dt>Host</dt>
        <dd className="t-record">{record.host}</dd>
        <dt>Value</dt>
        <dd className="t-record">{record.value}</dd>
      </dl>
      {record.note ? (
        <p className="t-small border-t border-line px-4 py-3 text-ink-2">{record.note}</p>
      ) : null}
    </div>
  );
}
