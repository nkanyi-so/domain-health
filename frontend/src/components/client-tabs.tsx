"use client";

// A client's three sections: Overview (what the rules found, then what the model suggests, never
// in one container), Records and Reputation. Also the "Mark as handled" and "Reopen" buttons:
// a click changes the list at once, and is undone with a notice if it does not save.

import Link from "next/link";
import { type KeyboardEvent, type ReactElement, useEffect, useRef, useState } from "react";
import type { ClientPage, Fix, Risk } from "@/lib/api-types";
import {
  ALL_SUGGESTIONS_HANDLED,
  EVAL_PATH,
  NO_FIXES_TODAY,
  NO_SUGGESTIONS_TODAY,
  RISKS_UNAVAILABLE_WHY,
  RULES_HEADING,
  RULES_LINE,
  RULES_TIP,
  SPLIT_LINK_TEXT,
  SUGGESTIONS_HEADING,
  SUGGESTIONS_LINE,
  SUGGESTIONS_TIP,
  SUGGESTIONS_UNAVAILABLE_TITLE,
} from "@/lib/view/advisory";
import {
  type ClickAction,
  afterClick,
  clickAnnouncement,
  handledItems,
  movedUpLine,
  pageSummary,
  ticksLine,
} from "@/lib/view/client-page";
import { basedOn } from "@/lib/view/evidence";
import {
  FIX_ACTION,
  FIX_CLAUSE,
  type Mark,
  type RecordId,
  type RecordView,
  actionOrder,
  instructionOf,
  markOfFix,
  recordOfFix,
  recordViews,
} from "@/lib/view/records";
import { type FigureRow, figureRows, figuresNeedAction } from "@/lib/view/reputation";
import type { Writes } from "@/lib/view/screens";
import { TABS, type TabId } from "@/lib/view/tabs";
import { announce } from "./announcer";
import { Chevron, StateMark } from "./icons";
import { AiTag, Banner, RuleTag, SeededTag } from "./parts";
import { OpenRow, RecordRow } from "./rows";
import { Tip } from "./tip";

const WHY_OFF: Partial<Record<Writes, string>> = {
  "old-day": "Handled can be marked on today's snapshot only.",
  fallback: "Marking handled is switched off while the live service cannot be reached.",
};

const MARK_WORDS: Record<Mark, string> = { ok: "Fine", confirm: "To confirm", fix: "To fix" };
const MARK_TONE: Record<Mark, string> = {
  ok: "text-ink-2",
  confirm: "text-notice",
  fix: "text-error",
};

async function save(
  page: ClientPage,
  riskId: string,
  action: ClickAction,
): Promise<ClientPage | null> {
  try {
    const response = await fetch(`/api/clients/${page.id}/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ day: page.snapshot.day, risk_id: riskId }),
    });
    return response.ok ? ((await response.json()) as ClientPage) : null;
  } catch {
    return null;
  }
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

interface SectionHeadProps {
  id: string;
  title: string;
  count: number | null;
  tip: string;
  tag: ReactElement;
}

/** A section's heading with its count, the note that explains it, and its Rule or AI tag. */
function SectionHead({ id, title, count, tip, tag }: SectionHeadProps): ReactElement {
  return (
    <div className="tip-line flex flex-wrap items-center gap-y-2">
      <h2 id={id} className="t-heading">
        {title}
        {count === null ? null : <span className="font-normal text-ink-2"> {count}</span>}
      </h2>
      <Tip about={title}>{tip}</Tip>
      <span className="ml-auto pl-3">{tag}</span>
    </div>
  );
}

function Figures({ rows, seeded }: { rows: readonly FigureRow[]; seeded: boolean }): ReactElement {
  return (
    <dl className="hairline-list">
      {rows.map((row) => (
        <div key={row.key} className="flex items-start justify-between gap-x-6 py-4">
          <div className="min-w-0">
            <dt className="t-name flex flex-wrap items-center gap-2">
              {row.label}
              {seeded ? <SeededTag /> : null}
            </dt>
            <dd className="t-small mt-1 text-ink-2">{row.what}</dd>
            {row.meter ? (
              <dd>
                <div
                  className="meter"
                  role="img"
                  aria-label={row.meter.label}
                  data-over={row.meter.over ? "true" : undefined}
                >
                  <span className={`meter-${row.meter.tenths}`} />
                </div>
              </dd>
            ) : null}
            {row.note ? (
              <dd
                className={`t-small mt-2 font-medium ${
                  row.tone === "bad"
                    ? "text-error"
                    : row.tone === "warn"
                      ? "text-notice"
                      : "text-ink"
                }`}
              >
                {row.note}
              </dd>
            ) : null}
          </div>
          <dd className="t-figure text-right whitespace-nowrap">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface ClientTabsProps {
  page: ClientPage;
  writes: Writes;
  admin: boolean;
  initialTab: TabId;
}

export function ClientTabs(props: ClientTabsProps): ReactElement {
  const { writes, admin } = props;
  const [page, setPage] = useState<ClientPage>(props.page);
  const [tab, setTab] = useState<TabId>(props.initialTab);
  const { snapshot } = page;
  const views = recordViews(snapshot.checks, snapshot.fixes);
  const actions = actionOrder(snapshot.fixes);
  // Which row is open. One at a time in each list.
  const [openFix, setOpenFix] = useState<string | null>(actions[0]?.type ?? null);
  const [openRecord, setOpenRecord] = useState<RecordId | null>(
    (views.find((view) => view.mark !== "ok") ?? views[0]).id,
  );
  const [openRisk, setOpenRisk] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [moved, setMoved] = useState<string | null>(null);
  // Where focus goes once the page has been redrawn: to "Reopen" after "Mark as handled", back
  // to the suggestion's own button after "Reopen", to a tab after a tile.
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    if (focusNext.current) {
      document.getElementById(focusNext.current)?.focus();
      focusNext.current = null;
    }
  });

  const off = WHY_OFF[writes] ?? null;
  const handled = handledItems(page);
  const movedLine = movedUpLine(page);
  const unavailable = snapshot.risks_status === "unavailable";
  const figures = figureRows(snapshot.sources, snapshot.fixes, snapshot.visible);
  const recordsNeed = views.some((view) => view.mark !== "ok");
  const figuresNeed = figuresNeedAction(snapshot.fixes);

  function show(next: TabId, focus: boolean): void {
    setTab(next);
    if (focus) {
      focusNext.current = `tab-${next}`;
    }
    // The address names the section, so a link to it opens there. A demo flag is kept.
    const address = new URL(window.location.href);
    if (next === "overview") {
      address.searchParams.delete("tab");
    } else {
      address.searchParams.set("tab", next);
    }
    window.history.replaceState(null, "", `${address.pathname}${address.search}`);
  }

  function tabKey(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const to =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? TABS.length - 1
          : step === 0
            ? null
            : (index + step + TABS.length) % TABS.length;
    if (to !== null) {
      event.preventDefault();
      show(TABS[to].id, true);
    }
  }

  async function click(risk: Risk, action: ClickAction): Promise<void> {
    if (off || busy) {
      return;
    }
    const before = page;
    // The click's own time; in a demo state the snapshot's day, so the dates shown do not move.
    const now = writes === "local" ? new Date(`${snapshot.day}T09:00:00Z`) : new Date();
    const next = afterClick(before, risk.id, action, now);
    // A reopened suggestion comes back open, with its button under the keyboard.
    focusNext.current = `${action === "handled" ? "reopen" : "mark"}-${risk.id}`;
    setOpenRisk(action === "handled" ? null : risk.id);
    setFailed(false);
    setMoved(risk.id);
    setPage(next);
    announce(clickAnnouncement(next, risk.id, action));
    if (writes === "local") {
      return;
    }
    setBusy(true);
    const saved = await save(before, risk.id, action);
    setBusy(false);
    if (saved) {
      setPage(saved);
    } else {
      // Not saved: the change is undone and the page says so.
      setPage(before);
      setFailed(true);
      setOpenRisk(action === "handled" ? risk.id : null);
      focusNext.current = `${action === "handled" ? "mark" : "reopen"}-${risk.id}`;
    }
  }

  function fixRow(fix: Fix): ReactElement {
    const record = recordOfFix(fix.type);
    const view: RecordView | undefined = views.find((entry) => entry.id === record);
    const open = openFix === fix.type;
    const toggle = (): void => setOpenFix(open ? null : fix.type);
    if (view) {
      return (
        <RecordRow
          key={fix.type}
          view={{ ...view, mark: markOfFix(fix.type) }}
          seeded={page.seeded}
          title={FIX_ACTION[fix.type]}
          open={open}
          onToggle={toggle}
        />
      );
    }
    const instruction = instructionOf(fix);
    return (
      <OpenRow
        key={fix.type}
        mark={markOfFix(fix.type)}
        title={FIX_ACTION[fix.type]}
        tag="Reputation"
        seeded={page.seeded}
        what="Read from this sender's reputation and sending figures."
        summary={`${capital(FIX_CLAUSE[fix.type])}.`}
        open={open}
        onToggle={toggle}
      >
        <p className="row-label">What to do</p>
        <p className="t-detail text-ink">{instruction.text}</p>
        <p className="t-small mt-1 text-ink-2">{instruction.source}</p>
        <button
          type="button"
          className="btn btn-secondary mt-4"
          onClick={() => show("reputation", true)}
        >
          See the figures
        </button>
      </OpenRow>
    );
  }

  const tiles: { label: string; mark: Mark; words: string; record: RecordId | null }[] = [
    ...views.map((view) => ({
      label: view.copy.title,
      mark: view.mark,
      words: MARK_WORDS[view.mark],
      record: view.id,
    })),
    {
      label: "Reputation",
      mark: figuresNeed ? "fix" : "ok",
      words: figuresNeed ? "To fix" : "Within limits",
      record: null,
    },
  ];

  /** A tile opens the section it is about: a record's row in Records, or Reputation. */
  function openTile(record: RecordId | null): void {
    if (record) {
      setOpenRecord(record);
    }
    show(record ? "records" : "reputation", true);
  }

  return (
    <>
      <p className="t-lead mt-2 text-ink-2">{pageSummary(page)}</p>

      <div role="tablist" aria-label="Sections" className="tabs mt-7">
        {TABS.map((entry, index) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            id={`tab-${entry.id}`}
            className="tab"
            aria-selected={tab === entry.id}
            aria-controls={`panel-${entry.id}`}
            tabIndex={tab === entry.id ? 0 : -1}
            onClick={() => show(entry.id, false)}
            onKeyDown={(event) => tabKey(event, index)}
          >
            {entry.label}
            {(entry.id === "records" && recordsNeed) ||
            (entry.id === "reputation" && figuresNeed) ? (
              <span className="tab-dot" role="img" aria-label="needs attention" />
            ) : null}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div
          role="tabpanel"
          id="panel-overview"
          aria-labelledby="tab-overview"
          className="rise mt-9"
        >
          <div className="grid grid-cols-2 gap-2 wide:grid-cols-4">
            {tiles.map((tile) => (
              <button
                key={tile.label}
                type="button"
                className="tile"
                onClick={() => openTile(tile.record)}
              >
                <StateMark state={tile.mark} size={18} />
                <span>
                  <span className="t-small block font-medium text-ink">{tile.label}</span>
                  <span className={`t-small mt-0.5 block ${MARK_TONE[tile.mark]}`}>
                    {tile.words}
                  </span>
                </span>
              </button>
            ))}
          </div>

          <section aria-labelledby="fixes-heading" className="mt-10">
            <SectionHead
              id="fixes-heading"
              title={RULES_HEADING}
              count={snapshot.fixes.length}
              tip={RULES_TIP}
              tag={<RuleTag />}
            />
            <p className="t-small mt-1.5 mb-3.5 text-ink-2">{RULES_LINE}</p>
            <div className="rule-list">
              {snapshot.fixes.length === 0 ? (
                <p className="t-detail py-4 text-ink">{NO_FIXES_TODAY}</p>
              ) : (
                actions.map(fixRow)
              )}
            </div>
          </section>

          <section aria-labelledby="advisory-heading" className="mt-11">
            <SectionHead
              id="advisory-heading"
              title={SUGGESTIONS_HEADING}
              count={unavailable ? null : snapshot.visible.length}
              tip={SUGGESTIONS_TIP}
              tag={<AiTag />}
            />
            <p className="t-small mt-1.5 mb-3.5 text-ink-2">
              {SUGGESTIONS_LINE}{" "}
              <Link href={EVAL_PATH} className="link">
                {SPLIT_LINK_TEXT}
              </Link>
            </p>
            {failed ? (
              <div className="mb-3.5">
                <Banner
                  tone="error"
                  role="alert"
                  title="That did not save, so nothing changed. Try again."
                />
              </div>
            ) : null}
            <div className="ai-list">
              {unavailable ? (
                <div className="py-4">
                  <p className="t-name">{SUGGESTIONS_UNAVAILABLE_TITLE}</p>
                  <p className="t-detail mt-1 text-ink-2">{RISKS_UNAVAILABLE_WHY}</p>
                </div>
              ) : snapshot.visible.length === 0 ? (
                <p className="t-detail py-4 text-ink">
                  {handled.length > 0 ? ALL_SUGGESTIONS_HANDLED : NO_SUGGESTIONS_TODAY}
                </p>
              ) : (
                snapshot.visible.map((risk) => {
                  const open = openRisk === risk.id;
                  return (
                    <div key={risk.id} className={moved === risk.id ? "row-in" : undefined}>
                      <div
                        className="row-head items-center"
                        onClick={() => setOpenRisk(open ? null : risk.id)}
                      >
                        <StateMark state="note" />
                        <h3 className="t-model-title min-w-0">
                          <button
                            type="button"
                            className="row-toggle"
                            aria-expanded={open}
                            aria-controls={`risk-${risk.id}`}
                          >
                            {risk.title}
                          </button>
                        </h3>
                        <Chevron open={open} />
                      </div>
                      {open ? (
                        <div id={`risk-${risk.id}`} className="row-body">
                          <p className="t-model text-ink">{risk.why}</p>
                          <p className="t-small mt-2.5 text-ink-2">{basedOn(risk.evidence)}</p>
                          <button
                            type="button"
                            id={`mark-${risk.id}`}
                            className="btn btn-secondary mt-4"
                            aria-disabled={off ? "true" : undefined}
                            aria-describedby={off ? "handled-off" : undefined}
                            onClick={() => void click(risk, "handled")}
                          >
                            Mark as handled
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
              {handled.map(({ risk, dates }) => (
                <div
                  key={risk.id}
                  className={`flex flex-wrap items-center gap-x-3.5 py-1.5 wide:pl-9 ${moved === risk.id ? "row-in" : ""}`}
                >
                  <span className="t-detail text-ink-2 line-through">{risk.title}</span>
                  <span className="t-small text-ink-2">{dates}</span>
                  <button
                    type="button"
                    id={`reopen-${risk.id}`}
                    className="btn btn-quiet ml-auto"
                    aria-disabled={off ? "true" : undefined}
                    aria-describedby={off ? "handled-off" : undefined}
                    aria-label={`Reopen: ${risk.title}`}
                    onClick={() => void click(risk, "reopen")}
                  >
                    Reopen
                  </button>
                </div>
              ))}
            </div>
            {movedLine ? <p className="t-small mt-2 text-ink-2">{movedLine}</p> : null}
            {off && (snapshot.visible.length > 0 || handled.length > 0) ? (
              <p id="handled-off" className="t-small mt-2 text-ink-2">
                {off}
              </p>
            ) : null}
            {handled.length > 0 ? (
              <p className="t-small mt-2 text-ink-2">{ticksLine(admin)}</p>
            ) : null}
          </section>
        </div>
      ) : null}

      {tab === "records" ? (
        <div
          role="tabpanel"
          id="panel-records"
          aria-labelledby="tab-records"
          className="rise mt-10"
        >
          <h2 className="t-heading">Records</h2>
          <p className="t-detail mt-1.5 mb-4 max-w-detail text-ink-2">
            Three public records tell inboxes whether a message from{" "}
            <span className="t-mono">{snapshot.domain}</span> is genuine. All three need to be right
            before reputation counts for much.
          </p>
          <div className="hairline-list">
            {views.map((view) => (
              <RecordRow
                key={view.id}
                view={view}
                seeded={page.seeded}
                open={openRecord === view.id}
                onToggle={() => setOpenRecord(openRecord === view.id ? null : view.id)}
              />
            ))}
          </div>
        </div>
      ) : null}

      {tab === "reputation" ? (
        <div
          role="tabpanel"
          id="panel-reputation"
          aria-labelledby="tab-reputation"
          className="rise mt-10"
        >
          <h2 className="t-heading">Reputation</h2>
          <p className="t-detail mt-1.5 mb-4 max-w-detail text-ink-2">
            How mailbox providers rate this sender, and how people respond to its email. Records get
            a message tested. This decides whether it lands in the inbox.
            {page.seeded ? " Demo figures." : ""}
          </p>
          <Figures rows={figures} seeded={page.seeded} />
        </div>
      ) : null}
    </>
  );
}
