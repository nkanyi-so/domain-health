// The client list as the page shows it: three groups (needs a fix, suggestions only, all clear),
// each client with one line a non-specialist can read and a count. The line is written from the
// client's own snapshot, when the page has it; the list alone carries only counts.

import type { ClientPage, FixType, RiskType } from "../api-types";
import type { ClientRow } from "./clients";
import { formatDay, formatTime, plural } from "./format";
import { capitalWord, countWord, fixesSentence, markOfFix } from "./records";

/** What a client's line is written from: its fixes and the risks in view, by type. */
export interface ClientDetail {
  fixes: FixType[];
  risks: RiskType[];
  finishedAt: string;
}

export type ClientDetails = Readonly<Record<string, ClientDetail>>;

export function detailOfPage(page: ClientPage): ClientDetail {
  return {
    fixes: page.snapshot.fixes.map((fix) => fix.type),
    risks: page.snapshot.visible.map((risk) => risk.type),
    finishedAt: page.snapshot.finished_at,
  };
}

export function detailsOfPages(pages: Readonly<Record<string, ClientPage>>): ClientDetails {
  return Object.fromEntries(Object.entries(pages).map(([id, page]) => [id, detailOfPage(page)]));
}

export type GroupKind = "fix" | "suggestions" | "clear" | "waiting";

export interface GroupRow {
  id: string;
  name: string;
  /** "No spoofing policy, and signing needs confirming." */
  summary: string;
  /** "1 to fix, 1 to confirm", "2 suggestions", or nothing. */
  count: string;
}

export interface ClientGroup {
  kind: GroupKind;
  title: string;
  rows: GroupRow[];
}

const TITLES: Record<GroupKind, string> = {
  fix: "Needs a fix",
  suggestions: "Suggestions only",
  clear: "All clear",
  waiting: "Not checked yet",
};

/** A model's suggestion in a few words, by its type. */
export const RISK_PHRASE: Readonly<Record<RiskType, string>> = {
  dmarc_policy_none: "a monitor-only spoofing policy",
  dmarc_partial_enforcement: "a spoofing policy that covers only part of the email",
  spf_near_lookup_limit: "a list of permitted senders close to its limit",
  spf_weak_all: "a lenient list of permitted senders",
  dkim_key_1024: "an older signing key",
  reputation_declining: "a falling sender rating",
  reputation_poor: "a poor sender rating",
  complaint_rate_elevated: "a raised complaint rate",
  bounce_rate_elevated: "a raised bounce rate",
  volume_spike: "a jump in sending volume",
  new_domain_volume: "a lot of email for a new domain",
  engagement_declining: "falling open rates",
  blocklist_recent: "a recent blocklist listing",
};

/** "An older signing key and a monitor-only spoofing policy." */
export function risksSentence(types: readonly RiskType[]): string {
  const phrases = [...new Set(types)].map((type) => RISK_PHRASE[type]);
  if (phrases.length === 0) {
    return "";
  }
  const joined =
    phrases.length === 1
      ? phrases[0]
      : `${phrases.slice(0, -1).join(", ")} and ${phrases[phrases.length - 1]}`;
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`;
}

/** "1 to fix, 1 to confirm" from the fixes' types; "2 to fix" from the count alone. */
export function fixCount(count: number, types: readonly FixType[] | null): string {
  if (types === null) {
    return `${count} to fix`;
  }
  const toConfirm = types.filter((type) => markOfFix(type) === "confirm").length;
  const toFix = types.length - toConfirm;
  return [toFix > 0 ? `${toFix} to fix` : null, toConfirm > 0 ? `${toConfirm} to confirm` : null]
    .filter(Boolean)
    .join(", ");
}

function kindOf(row: ClientRow): GroupKind {
  if (!row.fixes) {
    return "waiting";
  }
  if (row.fixes.count > 0) {
    return "fix";
  }
  return row.risks !== null && row.risks > 0 ? "suggestions" : "clear";
}

function groupRow(row: ClientRow, kind: GroupKind, detail: ClientDetail | undefined): GroupRow {
  const base = { id: row.id, name: row.name };
  switch (kind) {
    case "fix": {
      const types = detail && detail.fixes.length > 0 ? detail.fixes : null;
      return {
        ...base,
        summary: types ? fixesSentence(types) : row.domain,
        count: fixCount(row.fixes?.count ?? 0, types),
      };
    }
    case "suggestions": {
      const types = detail && detail.risks.length > 0 ? detail.risks : null;
      return {
        ...base,
        summary: types ? risksSentence(types) : row.domain,
        count: plural(row.risks ?? 0, "suggestion", "suggestions"),
      };
    }
    case "clear":
      return {
        ...base,
        summary:
          row.risksStatus === "unavailable"
            ? "Nothing to fix. Suggestions are unavailable today."
            : row.risksHandled > 0
              ? "Nothing to fix. Every suggestion is handled."
              : "Everything checks out.",
        count: "",
      };
    case "waiting":
      return { ...base, summary: "The daily check has not reached this client yet.", count: "" };
  }
}

/** The groups that have a client in them, in order. The rows keep the list's own order. */
export function clientGroups(rows: readonly ClientRow[], details: ClientDetails): ClientGroup[] {
  const kinds: GroupKind[] = ["fix", "suggestions", "clear", "waiting"];
  return kinds
    .map((kind) => ({
      kind,
      title: TITLES[kind],
      rows: rows
        .filter((row) => kindOf(row) === kind)
        .map((row) => groupRow(row, kind, details[row.id])),
    }))
    .filter((group) => group.rows.length > 0);
}

/** "Nine of twelve clients need a fix." */
export function listHeadline(rows: readonly ClientRow[]): string {
  const total = rows.length;
  const need = rows.filter((row) => kindOf(row) === "fix").length;
  if (need === 0) {
    return total === 1 ? "The client needs no fix." : "No client needs a fix.";
  }
  if (need === total) {
    return total === 1 ? "The client needs a fix." : `All ${countWord(total)} clients need a fix.`;
  }
  return `${capitalWord(need)} of ${countWord(total)} clients ${need === 1 ? "needs" : "need"} a fix.`;
}

/**
 * "Checked 30 Nov 2026 at 06:00 UTC." from the latest snapshot the page has, or the day alone
 * when it has none.
 */
export function checkedLine(day: string, details: ClientDetails): string {
  const times = Object.values(details)
    .map((detail) => detail.finishedAt)
    .sort();
  const latest = times[times.length - 1];
  return latest
    ? `Checked ${formatDay(latest)} at ${formatTime(latest)}.`
    : `Checked ${formatDay(day)}.`;
}
