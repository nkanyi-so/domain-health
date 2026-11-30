// The Reputation tab of a client's page: each seeded figure with a line saying what it is, its
// value, and a note that puts the value beside its limit or its previous reading. A figure a rule
// has a fix for points to "Needs action"; one a visible suggestion is based on points to
// "Suggestions". Nothing here judges a figure by itself: the rules and the model do that.

import type { Fix, FixType, Risk, RiskEvidence, Sources } from "../api-types";
import { formatCount, formatPercent, plural } from "./format";

/** The rules' limits (`COMPLAINT_LIMIT_PCT`, `BOUNCE_LIMIT_PCT` in backend/src/domain_health/rules.py). */
export const COMPLAINT_LIMIT_PCT = 0.3;
export const BOUNCE_LIMIT_PCT = 5;

export type FigureKey =
  "rating" | "complaints" | "bounces" | "volume" | "open-rate" | "blocklists" | "domain-age";

export type FigureTone = "plain" | "warn" | "bad";

export interface Meter {
  /** How much of the limit is used, in tenths, from 0 to 10. */
  tenths: number;
  over: boolean;
  /** The same thing in words, for a screen reader. */
  label: string;
}

export interface FigureRow {
  key: FigureKey;
  label: string;
  what: string;
  value: string;
  note: string | null;
  tone: FigureTone;
  meter: Meter | null;
}

const FIGURE_OF_EVIDENCE: Partial<Record<RiskEvidence, FigureKey>> = {
  "sources.reputation.grade": "rating",
  "sources.reputation.previous_grade": "rating",
  "sources.complaint_rate_pct": "complaints",
  "sources.bounce_rate_pct": "bounces",
  "sources.volume_7d": "volume",
  "sources.volume_prev_7d": "volume",
  "sources.open_rate_pct": "open-rate",
  "sources.open_rate_prev_pct": "open-rate",
  "sources.blocklist.listed": "blocklists",
  "sources.blocklist.listings_90d": "blocklists",
  "sources.blocklist.days_since_delisted": "blocklists",
  "sources.domain_age_days": "domain-age",
};

const FIGURE_OF_FIX: Partial<Record<FixType, FigureKey>> = {
  blocklist_listed: "blocklists",
  complaint_rate_over_limit: "complaints",
  bounce_rate_over_limit: "bounces",
};

const SEE_ACTION = "See Needs action.";
const SEE_SUGGESTIONS = "See Suggestions.";

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function meter(label: string, value: number, limit: number, limitWords: string): Meter {
  const share = Math.max(0, Math.min(1, value / limit));
  return {
    tenths: Math.round(share * 10),
    over: value >= limit,
    label: `${label} ${formatPercent(value)}, against a limit of ${limitWords}`,
  };
}

function underLimit(value: number, limit: number, limitWords: string): string {
  if (value >= limit) {
    return `Over the ${limitWords} limit.`;
  }
  return value <= limit / 2
    ? `Well under the ${limitWords} limit.`
    : `Under the ${limitWords} limit.`;
}

function volumeNote(now: number, before: number): string {
  if (now === before) {
    return "The same as the week before.";
  }
  return `${now > before ? "Up" : "Down"} from ${formatCount(before)} the week before.`;
}

function blocklistNote(sources: Sources): string {
  const { listings_90d, days_since_delisted } = sources.blocklist;
  const listings =
    listings_90d === 0
      ? "None in the last 90 days."
      : `${plural(listings_90d, "listing", "listings")} in the last 90 days.`;
  return days_since_delisted === null
    ? listings
    : `${listings} Delisted ${plural(days_since_delisted, "day", "days")} ago.`;
}

/** The seven figures, in the order the page shows them. */
export function figureRows(
  sources: Sources,
  fixes: readonly Fix[],
  visible: readonly Risk[],
): FigureRow[] {
  const fixed = new Set(fixes.map((fix) => FIGURE_OF_FIX[fix.type]).filter(Boolean));
  const suggested = new Set(
    visible.flatMap((risk) => risk.evidence.map((field) => FIGURE_OF_EVIDENCE[field])),
  );
  const { reputation } = sources;
  const rows: Omit<FigureRow, "tone">[] = [
    {
      key: "rating",
      label: "Sender rating",
      what: "How much mailbox providers trust this sender. There are four levels: High, Medium, Low and Bad.",
      value: capital(reputation.grade),
      note:
        reputation.grade === reputation.previous_grade
          ? "Unchanged since the last reading."
          : `Was ${capital(reputation.previous_grade)} at the last reading.`,
      meter: null,
    },
    {
      key: "complaints",
      label: "Complaints",
      what: "How often people mark this email as spam.",
      value: formatPercent(sources.complaint_rate_pct),
      note: underLimit(sources.complaint_rate_pct, COMPLAINT_LIMIT_PCT, "0.30%"),
      meter: meter("Complaints", sources.complaint_rate_pct, COMPLAINT_LIMIT_PCT, "0.30%"),
    },
    {
      key: "bounces",
      label: "Bounces",
      what: "How often an address refuses the email, usually because it no longer exists.",
      value: formatPercent(sources.bounce_rate_pct),
      note: underLimit(sources.bounce_rate_pct, BOUNCE_LIMIT_PCT, "5%"),
      meter: meter("Bounces", sources.bounce_rate_pct, BOUNCE_LIMIT_PCT, "5%"),
    },
    {
      key: "volume",
      label: "Weekly volume",
      what: "How many emails went out in the last seven days. Sudden jumps make inboxes cautious.",
      value: formatCount(sources.volume_7d),
      note: volumeNote(sources.volume_7d, sources.volume_prev_7d),
      meter: null,
    },
    {
      key: "open-rate",
      label: "Open rate",
      what: "How many recipients opened the email.",
      value: formatPercent(sources.open_rate_pct),
      note:
        sources.open_rate_prev_pct === null
          ? "No earlier period to compare with."
          : `Was ${formatPercent(sources.open_rate_prev_pct)} the period before.`,
      meter: null,
    },
    {
      key: "blocklists",
      label: "Blocklists",
      what: "Public lists of senders that many inboxes refuse outright.",
      value: sources.blocklist.listed ? "Listed" : "Not listed",
      note: blocklistNote(sources),
      meter: null,
    },
    {
      key: "domain-age",
      label: "Domain age",
      what: "New domains are trusted less until they build a sending history.",
      value: plural(sources.domain_age_days, "day", "days"),
      note: null,
      meter: null,
    },
  ];
  return rows.map((row) => {
    const tone: FigureTone = fixed.has(row.key) ? "bad" : suggested.has(row.key) ? "warn" : "plain";
    const pointer = tone === "bad" ? SEE_ACTION : tone === "warn" ? SEE_SUGGESTIONS : null;
    const note = [row.note, pointer].filter(Boolean).join(" ");
    return { ...row, tone, note: note === "" ? null : note };
  });
}

/** Whether a rule has a fix that reads the figures: the Reputation tile and tab say so. */
export function figuresNeedAction(fixes: readonly Fix[]): boolean {
  return fixes.some((fix) => FIGURE_OF_FIX[fix.type] !== undefined);
}
