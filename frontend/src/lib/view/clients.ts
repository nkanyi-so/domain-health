// The client list: what each row holds and the order of the rows.

import type { ClientList, ClientSummary } from "../api-types";
import { formatDay, plural } from "./format";

export interface ClientRow {
  id: string;
  name: string;
  domain: string;
  /** Null when the day has no snapshot. */
  fixes: { count: number; text: string } | null;
  /** The model's suggestions in view. Null when the day has no snapshot. */
  risks: number | null;
  /** How many suggestions this visitor has marked handled. */
  risksHandled: number;
  risksStatus: "ranked" | "unavailable" | null;
  snapshot: string;
}

export function fixesText(count: number): string {
  return count === 0 ? "Nothing to fix" : plural(count, "fix", "fixes");
}

/**
 * Most fixes first, then by name. The suggestion count never sorts anything: a client with five
 * suggestions and no fix comes after a client with one fix.
 */
export function sortClients(clients: readonly ClientSummary[]): ClientSummary[] {
  return [...clients].sort(
    (a, b) => (b.today?.fixes ?? 0) - (a.today?.fixes ?? 0) || a.name.localeCompare(b.name, "en"),
  );
}

/** `today` is the day the list is for; a snapshot of another day shows its date. */
export function clientRows(list: ClientList, isToday: boolean): ClientRow[] {
  return sortClients(list.clients).map((client) => {
    const day = client.today;
    return {
      id: client.id,
      name: client.name,
      domain: client.domain,
      fixes: day ? { count: day.fixes, text: fixesText(day.fixes) } : null,
      risks: day ? (day.risks_status === "unavailable" ? 0 : day.risks_visible) : null,
      risksHandled: day ? day.risks_handled : 0,
      risksStatus: day ? day.risks_status : null,
      snapshot: !day ? "No snapshot today" : isToday ? "Today" : formatDay(day.day),
    };
  });
}
