// From what the backend answered to what a screen draws. Pure: the loaders in `lib/server/data.ts`
// fetch, this decides. A backend that cannot be reached gives the bundled snapshots; a backend
// that answers "no" (a 4xx) never does.

import type { ClientList, ClientPage } from "../api-types";
import type { FallbackData } from "../fallback";
import {
  type ClientDetails,
  type ClientGroup,
  checkedLine,
  clientGroups,
  detailsOfPages,
  listHeadline,
} from "./client-groups";
import { type SnapshotState, snapshotState } from "./client-page";
import { type ClientRow, clientRows } from "./clients";
import { formatDay } from "./format";

export type ListLoad = { kind: "ok"; list: ClientList } | { kind: "unreachable" };

export type ClientListView =
  | { kind: "loading" }
  | {
      kind: "list";
      rows: ClientRow[];
      /** The rows as the page groups them: needs a fix, suggestions only, all clear. */
      groups: ClientGroup[];
      /** "Nine of twelve clients need a fix." */
      headline: string;
      /** "Checked 30 Nov 2026 at 06:00 UTC." */
      checked: string;
      /** The day the bundled snapshots were saved for, when they are what is shown. */
      fallbackDay: string | null;
    };

function listView(
  rows: ClientRow[],
  day: string,
  details: ClientDetails,
  fallbackDay: string | null,
): ClientListView {
  return {
    kind: "list",
    rows,
    groups: clientGroups(rows, details),
    headline: listHeadline(rows),
    checked: checkedLine(day, details),
    fallbackDay,
  };
}

/**
 * `pages` are the clients' own snapshots, where the page could load them: each client's line is
 * written from its own. Without one a row falls back to its counts. The bundled list comes with
 * its bundled snapshots.
 */
export function clientListView(
  load: ListLoad,
  fallback: FallbackData,
  pages: Readonly<Record<string, ClientPage>> = {},
): ClientListView {
  if (load.kind === "unreachable") {
    return listView(
      clientRows(fallback.clients, false),
      fallback.clients.day,
      detailsOfPages(fallback.snapshots),
      fallback.generated_for_day,
    );
  }
  return listView(clientRows(load.list, true), load.list.day, detailsOfPages(pages), null);
}

export type PageLoad =
  | { kind: "ok"; page: ClientPage }
  | { kind: "no-snapshot" }
  | { kind: "no-such-client" }
  | { kind: "unreachable" };

export interface KnownClient {
  id: string;
  name: string;
  domain: string;
}

/**
 * Whether "Mark handled" and "Reopen" work on this view.
 * `on`: they save. `local`: a demo state, they change this page only. `old-day`: an earlier
 * snapshot is shown in place of today's. `fallback`: the backend cannot be reached.
 */
export type Writes = "on" | "local" | "old-day" | "fallback";

export type ClientPageView =
  | { kind: "loading" }
  | { kind: "no-such-client" }
  /** Today has no snapshot and there is no earlier one to show. */
  | { kind: "no-snapshot"; client: KnownClient }
  | {
      kind: "snapshot";
      page: ClientPage;
      state: SnapshotState;
      /** Set when today has no snapshot and this earlier one is shown in its place. */
      shownInsteadOfToday: boolean;
      fallbackDay: string | null;
      admin: boolean;
      writes: Writes;
      /**
       * How many of the ranked risks were recorded for other seeded clients and moved onto this
       * page. Only a demo state ever has any.
       */
      borrowedRisks: number;
    };

export interface ClientPageLoads {
  id: string;
  today: PageLoad;
  /** Asked for only when today has no snapshot: the day before. */
  earlier: PageLoad | null;
  admin: boolean;
}

function known(id: string, fallback: FallbackData): KnownClient {
  const client = fallback.clients.clients.find((entry) => entry.id === id);
  return client ? { id, name: client.name, domain: client.domain } : { id, name: id, domain: "" };
}

export function snapshotView(
  page: ClientPage,
  rest: {
    shownInsteadOfToday?: boolean;
    fallbackDay?: string | null;
    admin?: boolean;
    writes: Writes;
    borrowedRisks?: number;
  },
): ClientPageView {
  return {
    kind: "snapshot",
    page,
    state: snapshotState(page),
    shownInsteadOfToday: rest.shownInsteadOfToday ?? false,
    fallbackDay: rest.fallbackDay ?? null,
    admin: rest.admin ?? false,
    writes: rest.writes,
    borrowedRisks: rest.borrowedRisks ?? 0,
  };
}

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"];

function countWord(count: number): string {
  return COUNT_WORDS[count] ?? String(count);
}

/**
 * The "Model output" fact on a client page. A page that carries risks recorded for another
 * client says so here, and never says its list is one recorded model run.
 */
export function modelOutputFact(view: { page: ClientPage; borrowedRisks: number }): string {
  const { snapshot } = view.page;
  if (snapshot.risks_status === "unavailable") {
    return "Dropped: it did not pass its checks";
  }
  if (view.borrowedRisks > 0) {
    return `Put together for this demo state: ${countWord(view.borrowedRisks)} of these risks were recorded for other seeded clients and moved here to show ${countWord(snapshot.ranked.length)}. Their wording does not describe this client.`;
  }
  return "Recorded from a real model run, not generated on this visit";
}

export function clientPageView(loads: ClientPageLoads, fallback: FallbackData): ClientPageView {
  const { id, today, earlier, admin } = loads;
  switch (today.kind) {
    case "ok":
      return snapshotView(today.page, { admin, writes: "on" });
    case "no-such-client":
      return { kind: "no-such-client" };
    case "unreachable": {
      const saved = Object.hasOwn(fallback.snapshots, id) ? fallback.snapshots[id] : null;
      // The bundled pages were made as the shared list with nothing handled: no one is signed in
      // to anything while they show, and nothing can be marked.
      return saved
        ? snapshotView(saved, { fallbackDay: fallback.generated_for_day, writes: "fallback" })
        : { kind: "no-such-client" };
    }
    case "no-snapshot":
      return earlier?.kind === "ok"
        ? snapshotView(earlier.page, { shownInsteadOfToday: true, admin, writes: "old-day" })
        : { kind: "no-snapshot", client: known(id, fallback) };
  }
}

export const FALLBACK_TITLE = "You are looking at a saved copy.";

/** The saved-copy notice's words (state 15). */
export function fallbackNotice(day: string): string {
  return `The live service is not answering, so these are the results saved with this site on ${formatDay(day)}. They may be out of date. Marking handled and the live check are switched off until it is back.`;
}
