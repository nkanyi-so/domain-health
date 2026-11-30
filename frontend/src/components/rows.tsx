"use client";

// The rows that open: a record (permitted senders, signature, spoofing policy), a fix under
// "Needs action", and what is inside each. Shared by the check page and a client's page, so the
// two read alike. The row's name is a real button; a press anywhere on the head works it.

import { type ReactElement, type ReactNode, useId } from "react";
import type { RecordView, Sender } from "@/lib/view/records";
import { CopyBlock } from "./copy-block";
import { Chevron, type MarkState, StateMark } from "./icons";
import { SeededTag } from "./parts";
import { Tip } from "./tip";

export interface OpenRowProps {
  mark: MarkState;
  title: string;
  /** The record's own name beside the title: "SPF". */
  tag?: string;
  tip?: string;
  /** Seeded data carries its tag. */
  seeded?: boolean;
  what?: string;
  summary?: string;
  /** The closed row's short version of its list. Left out while the row is open. */
  chips?: ReactNode;
  open: boolean;
  /** Left out for a row that cannot open yet (a lookup still running). */
  onToggle?: () => void;
  /** Ids for the name button, where a page moves focus to it. */
  buttonId?: string;
  children?: ReactNode;
}

export function OpenRow(props: OpenRowProps): ReactElement {
  const { mark, title, tag, tip, seeded, what, summary, chips, open, onToggle, children } = props;
  const bodyId = useId();
  const name = (
    <>
      {title}
      {tag ? <span className="row-tag"> {tag}</span> : null}
    </>
  );
  return (
    <div>
      <div className="row-head" data-still={onToggle ? undefined : "true"} onClick={onToggle}>
        <span className="pt-px">
          <StateMark state={mark} />
        </span>
        <div className="min-w-0">
          <h3 className="t-name tip-line">
            {onToggle ? (
              <button
                type="button"
                id={props.buttonId}
                className="row-toggle"
                aria-expanded={open}
                aria-controls={bodyId}
              >
                {name}
              </button>
            ) : (
              name
            )}
            {seeded || tip ? (
              <>
                {seeded ? " " : null}
                {/* The tag and the "i" keep to one line, so the "i" is never left by itself. */}
                <span className="whitespace-nowrap">
                  {seeded ? <SeededTag /> : null}
                  {tip ? <Tip about={tag ?? title}>{tip}</Tip> : null}
                </span>
              </>
            ) : null}
          </h3>
          {what ? <p className="t-small mt-1 text-ink-2">{what}</p> : null}
          {summary ? <p className="t-small mt-1.5 text-ink">{summary}</p> : null}
          {/* Chips are the closed row's summary: an open row shows the full list instead. */}
          {open ? null : chips}
        </div>
        {onToggle ? <Chevron open={open} /> : <span />}
      </div>
      {open ? (
        <div id={bodyId} className="row-body">
          {children}
        </div>
      ) : null}
    </div>
  );
}

const CHIPS_SHOWN = 4;

function chipClass(sender: Sender): string {
  return sender.tone === "warn"
    ? "chip chip-mono chip-warn"
    : sender.tone === "bad"
      ? "chip chip-mono chip-missed"
      : "chip chip-mono";
}

/** The first four entries of a record's list as chips, and how many more there are. */
export function SenderChips({ entries }: { entries: readonly Sender[] }): ReactElement | null {
  if (entries.length === 0) {
    return null;
  }
  const more = entries.length - CHIPS_SHOWN;
  return (
    <ul className="mt-2.5 flex flex-wrap gap-1.5">
      {entries.slice(0, CHIPS_SHOWN).map((sender, index) => (
        <li key={`${index}-${sender.name}`} className={chipClass(sender)}>
          {sender.tone === "warn" ? `${sender.name} ?` : sender.name}
        </li>
      ))}
      {more > 0 ? <li className="chip chip-more">+{more} more</li> : null}
    </ul>
  );
}

const TONE_CLASS: Record<Sender["tone"], string> = {
  plain: "text-ink-2",
  warn: "text-notice",
  bad: "text-error",
};

export interface RecordDetailProps {
  view: RecordView;
  seeded: boolean;
}

/** What an opened record row holds, top to bottom. */
export function RecordDetail({ view, seeded }: RecordDetailProps): ReactElement {
  return (
    <>
      {view.found.length > 0 ? (
        <div>
          <p className="row-label">What we found</p>
          {view.found.map((line) => (
            <p key={line} className="t-detail text-ink">
              {line}
            </p>
          ))}
        </div>
      ) : null}
      {view.todo.length > 0 ? (
        <div className={view.found.length > 0 ? "mt-4" : undefined}>
          <p className="row-label">What to do</p>
          {view.todo.map((instruction) => (
            <div key={instruction.text}>
              <p className="t-detail text-ink">{instruction.text}</p>
              <p className="t-small mt-1 flex flex-wrap items-center gap-2 text-ink-2">
                {instruction.source}
                {seeded ? <SeededTag /> : null}
              </p>
            </div>
          ))}
        </div>
      ) : null}
      {view.senders ? (
        <div className="mt-4">
          <p className="row-label">{view.senders.label}</p>
          <ul className="border-b border-line">
            {view.senders.entries.map((sender, index) => (
              <li
                key={`${index}-${sender.name}`}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line py-3"
              >
                <span className="min-w-0">
                  <span className="t-record block text-ink">{sender.name}</span>
                  <span className="t-small block text-ink-2">{sender.kind}</span>
                </span>
                <span className={`t-small font-medium ${TONE_CLASS[sender.tone]}`}>
                  {sender.state}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {view.publish ? (
        <div className="mt-5">
          <CopyBlock record={view.publish} />
        </div>
      ) : null}
      {view.records.length > 0 ? (
        <div className="mt-5">
          <p className="row-label">
            {view.records.length === 1 ? "The record, as published" : "The records, as published"}
          </p>
          <div className="well flex flex-col gap-2">
            {view.records.map((record, index) => (
              <p key={`${index}-${record}`} className="t-record text-ink">
                {record}
              </p>
            ))}
          </div>
          {view.foundAt ? <p className="t-small mt-1.5 text-ink-2">{view.foundAt}</p> : null}
        </div>
      ) : null}
      <div className="mt-5 border-t border-line pt-4">
        <p className="row-label">What this record is</p>
        <p className="t-detail text-ink-2">{view.copy.explain}</p>
      </div>
    </>
  );
}

export interface RecordRowProps {
  view: RecordView;
  seeded: boolean;
  open: boolean;
  onToggle: () => void;
  /** A title in place of the record's plain name: what to do, under "Needs action". */
  title?: string;
  buttonId?: string;
}

export function RecordRow(props: RecordRowProps): ReactElement {
  const { view, seeded, open, onToggle, title } = props;
  return (
    <OpenRow
      mark={view.mark}
      title={title ?? view.copy.title}
      tag={view.copy.tag}
      tip={view.copy.tip}
      seeded={seeded}
      what={view.copy.what}
      summary={view.summary}
      chips={view.senders ? <SenderChips entries={view.senders.entries} /> : null}
      open={open}
      onToggle={onToggle}
      buttonId={props.buttonId}
    >
      <RecordDetail view={view} seeded={seeded} />
    </OpenRow>
  );
}
