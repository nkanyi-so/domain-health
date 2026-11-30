import { describe, expect, it } from "vitest";
import type { ClientList, ClientSummary, FixType, RiskType } from "../api-types";
import { FALLBACK } from "../fallback";
import {
  RISK_PHRASE,
  checkedLine,
  clientGroups,
  detailsOfPages,
  fixCount,
  listHeadline,
  risksSentence,
} from "./client-groups";
import { clientRows } from "./clients";
import { FIX_ACTION, FIX_CLAUSE, fixesSentence } from "./records";
import { clientListView } from "./screens";

function client(
  name: string,
  fixes: number | null,
  risks = 0,
  rest: { status?: "ranked" | "unavailable"; handled?: number } = {},
): ClientSummary {
  const id = name.toLowerCase();
  return {
    id,
    name,
    domain: `${id}.example`,
    seeded: true,
    today:
      fixes === null
        ? null
        : {
            day: "2026-11-20",
            fixes,
            risks_visible: risks,
            risks_handled: rest.handled ?? 0,
            risks_status: rest.status ?? "ranked",
          },
  };
}

function rowsOf(clients: ClientSummary[]): ReturnType<typeof clientRows> {
  const list: ClientList = { day: "2026-11-20", clients };
  return clientRows(list, true);
}

describe("the client list's groups", () => {
  const rows = clientRows(FALLBACK.clients, true);
  const groups = clientGroups(rows, detailsOfPages(FALLBACK.snapshots));

  it("sorts the twelve seeded clients into three groups, every client once", () => {
    expect(groups.map((group) => [group.kind, group.title, group.rows.length])).toEqual([
      ["fix", "Needs a fix", 9],
      ["suggestions", "Suggestions only", 2],
      ["clear", "All clear", 1],
    ]);
    expect(groups.flatMap((group) => group.rows.map((row) => row.id)).sort()).toEqual(
      FALLBACK.clients.clients.map((entry) => entry.id).sort(),
    );
    expect(listHeadline(rows)).toBe("Nine of twelve clients need a fix.");
  });

  it("writes each client's line from its own fixes, and its count from their kinds", () => {
    const line = Object.fromEntries(
      groups.flatMap((group) => group.rows.map((row) => [row.id, [row.summary, row.count]])),
    );

    expect(line["northwind-cycles"]).toEqual([
      "No spoofing policy, and signing needs confirming.",
      "1 to fix, 1 to confirm",
    ]);
    expect(line["emberglow-events"]).toEqual([
      "Complaints and bounces are both over the limit.",
      "2 to fix",
    ]);
    expect(line["copperkettle-kitchen"]).toEqual([
      "Anyone may send as this domain, and the signing key is too short.",
      "2 to fix",
    ]);
    expect(line["silverbrook-dental"]).toEqual(["The domain is on a blocklist.", "1 to fix"]);
    expect(line["oakhaven-outfitters"]).toEqual([
      "An older signing key and a monitor-only spoofing policy.",
      "2 suggestions",
    ]);
    expect(line["willowmere-pets"]).toEqual([
      "A list of permitted senders close to its limit.",
      "1 suggestion",
    ]);
    expect(line["harbourlight-books"]).toEqual(["Everything checks out.", ""]);
  });

  it("never counts a suggestion towards the group a client with a fix is in", () => {
    const [group] = clientGroups(rowsOf([client("Alpha", 1, 4)]), {});

    expect(group.kind).toBe("fix");
    expect(group.rows[0].count).toBe("1 to fix");
  });

  it("falls back to the domain and the count when a client's snapshot did not arrive", () => {
    const [fix, suggestions] = clientGroups(
      rowsOf([client("Alpha", 2), client("Bravo", 0, 3)]),
      {},
    );

    expect(fix.rows[0]).toMatchObject({ summary: "alpha.example", count: "2 to fix" });
    expect(suggestions.rows[0]).toMatchObject({
      summary: "bravo.example",
      count: "3 suggestions",
    });
  });

  it("says why a client with nothing in view is clear, and keeps one with no snapshot apart", () => {
    const groups = clientGroups(
      rowsOf([
        client("Alpha", 0, 0, { status: "unavailable" }),
        client("Bravo", 0, 0, { handled: 2 }),
        client("Charlie", null),
      ]),
      {},
    );

    expect(groups.map((group) => group.kind)).toEqual(["clear", "waiting"]);
    expect(groups[0].rows.map((row) => row.summary)).toEqual([
      "Nothing to fix. Suggestions are unavailable today.",
      "Nothing to fix. Every suggestion is handled.",
    ]);
    expect(groups[1].title).toBe("Not checked yet");
  });
});

describe("the client list's headline", () => {
  it("counts in words and agrees with its number", () => {
    expect(listHeadline(rowsOf([client("A", 1), client("B", 0)]))).toBe(
      "One of two clients needs a fix.",
    );
    expect(listHeadline(rowsOf([client("A", 0), client("B", 0)]))).toBe("No client needs a fix.");
    expect(listHeadline(rowsOf([client("A", 2), client("B", 1)]))).toBe(
      "All two clients need a fix.",
    );
  });

  it("says when the list was checked, from the latest snapshot it has", () => {
    expect(checkedLine("2026-01-04", detailsOfPages(FALLBACK.snapshots))).toBe(
      "Checked 4 Jan 2026 at 06:00 UTC.",
    );
    expect(checkedLine("2026-01-04", {})).toBe("Checked 4 Jan 2026.");
  });

  it("is on the list view, with the bundled snapshots when the backend is away", () => {
    const away = clientListView({ kind: "unreachable" }, FALLBACK);
    const live = clientListView({ kind: "ok", list: FALLBACK.clients }, FALLBACK);

    expect(away).toMatchObject({
      kind: "list",
      headline: "Nine of twelve clients need a fix.",
      checked: "Checked 4 Jan 2026 at 06:00 UTC.",
    });
    // With no snapshot loaded the live list still groups and counts; it has no time to give.
    expect(live).toMatchObject({ kind: "list", checked: "Checked 4 Jan 2026." });
    expect(live.kind === "list" && live.groups.map((group) => group.rows.length)).toEqual([
      9, 2, 1,
    ]);
  });
});

describe("the words for a fix and for a suggestion", () => {
  const fixTypes = Object.keys(FIX_CLAUSE) as FixType[];
  const riskTypes = Object.keys(RISK_PHRASE) as RiskType[];

  it("has a line and an action for every fix the seeded snapshots hold", () => {
    const seen = new Set(
      Object.values(FALLBACK.snapshots).flatMap((page) =>
        page.snapshot.fixes.map((fix) => fix.type),
      ),
    );

    expect(fixTypes).toHaveLength(12);
    for (const type of seen) {
      expect(FIX_CLAUSE[type]).toBeTruthy();
      expect(FIX_ACTION[type]).toBeTruthy();
    }
  });

  it("has a phrase for every risk type the model may pick", () => {
    expect(riskTypes).toHaveLength(13);
  });

  it("joins them as a sentence, each said once", () => {
    expect(fixesSentence(["spf_missing"])).toBe("No list of permitted senders.");
    expect(fixesSentence(["spf_missing", "dmarc_missing", "dmarc_missing"])).toBe(
      "No list of permitted senders, and no spoofing policy.",
    );
    expect(risksSentence(["volume_spike", "new_domain_volume", "reputation_poor"])).toBe(
      "A jump in sending volume, a lot of email for a new domain and a poor sender rating.",
    );
    expect(fixCount(3, null)).toBe("3 to fix");
    expect(fixCount(1, ["dkim_missing"])).toBe("1 to confirm");
  });
});
