import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { FALLBACK } from "../fallback";
import {
  BOUNCE_LIMIT_PCT,
  COMPLAINT_LIMIT_PCT,
  type FigureRow,
  figureRows,
  figuresNeedAction,
} from "./reputation";

function rowsOf(id: string): Record<string, FigureRow> {
  const { snapshot } = FALLBACK.snapshots[id];
  const rows = figureRows(snapshot.sources, snapshot.fixes, snapshot.visible);
  return Object.fromEntries(rows.map((row) => [row.key, row]));
}

describe("the Reputation tab's figures", () => {
  it("holds the limits the backend's rules hold", () => {
    const rules = readFileSync(
      resolve(__dirname, "../../../../backend/src/domain_health/rules.py"),
      "utf8",
    );

    expect(rules).toContain(`COMPLAINT_LIMIT_PCT = ${COMPLAINT_LIMIT_PCT.toFixed(2)}\n`);
    expect(rules).toContain(`BOUNCE_LIMIT_PCT = ${BOUNCE_LIMIT_PCT.toFixed(1)}\n`);
    expect(rules).toContain("the rate is over the 0.30% limit");
    expect(rules).toContain("the bounce rate is over the 5% limit");
  });

  it("are seven, in order, each with a line saying what it is", () => {
    const { snapshot } = FALLBACK.snapshots["northwind-cycles"];
    const rows = figureRows(snapshot.sources, snapshot.fixes, snapshot.visible);

    expect(rows.map((row) => row.label)).toEqual([
      "Sender rating",
      "Complaints",
      "Bounces",
      "Weekly volume",
      "Open rate",
      "Blocklists",
      "Domain age",
    ]);
    for (const row of rows) {
      expect(row.what.endsWith(".")).toBe(true);
    }
  });

  it("put each value beside its limit or its last reading", () => {
    const rows = rowsOf("northwind-cycles");

    // The volume suggestion is based on the rating too, so the rating points to it.
    expect([rows.rating.value, rows.rating.note]).toEqual([
      "Medium",
      "Unchanged since the last reading. See Suggestions.",
    ]);
    expect([rows.complaints.value, rows.complaints.note]).toEqual([
      "0.06%",
      "Well under the 0.30% limit.",
    ]);
    expect(rows.complaints.meter).toEqual({
      tenths: 2,
      over: false,
      label: "Complaints 0.06%, against a limit of 0.30%",
    });
    expect([rows.bounces.value, rows.bounces.note]).toEqual(["1.8%", "Well under the 5% limit."]);
    expect([rows["open-rate"].value, rows["open-rate"].note]).toEqual([
      "38%",
      "No earlier period to compare with.",
    ]);
    expect([rows.blocklists.value, rows.blocklists.note]).toEqual([
      "Not listed",
      "None in the last 90 days.",
    ]);
  });

  it("point to Suggestions from a figure a suggestion in view is based on", () => {
    const rows = rowsOf("northwind-cycles");

    expect(rows.volume).toMatchObject({
      value: "9,000",
      note: "Up from 1,500 the week before. See Suggestions.",
      tone: "warn",
    });
    expect(rows["domain-age"]).toMatchObject({
      value: "21 days",
      note: "See Suggestions.",
      tone: "warn",
    });
    // No suggestion is based on the complaint rate here, so it carries no pointer.
    expect(rows.complaints.tone).toBe("plain");
    expect(rowsOf("harbourlight-books")["domain-age"].note).toBeNull();
  });

  it("point to Needs action from a figure a rule has a fix for", () => {
    const emberglow = rowsOf("emberglow-events");
    const silverbrook = rowsOf("silverbrook-dental");

    expect(emberglow.complaints).toMatchObject({ tone: "bad" });
    expect(emberglow.complaints.note).toBe("Over the 0.30% limit. See Needs action.");
    expect(emberglow.complaints.meter).toMatchObject({ tenths: 10, over: true });
    expect(emberglow.bounces.note).toBe("Over the 5% limit. See Needs action.");
    expect(silverbrook.blocklists).toMatchObject({ value: "Listed", tone: "bad" });
    expect(figuresNeedAction(FALLBACK.snapshots["emberglow-events"].snapshot.fixes)).toBe(true);
    expect(figuresNeedAction(FALLBACK.snapshots["northwind-cycles"].snapshot.fixes)).toBe(false);
  });

  it("say a rating that moved, and a volume that fell", () => {
    const page = FALLBACK.snapshots["harbourlight-books"];
    const rows = figureRows(
      {
        ...page.snapshot.sources,
        reputation: { grade: "low", previous_grade: "high" },
        volume_7d: 500,
        volume_prev_7d: 900,
        open_rate_prev_pct: 41,
        blocklist: { listed: false, listings_90d: 2, days_since_delisted: 9 },
      },
      [],
      [],
    );
    const note = Object.fromEntries(rows.map((row) => [row.key, row.note]));

    expect(note.rating).toBe("Was High at the last reading.");
    expect(note.volume).toBe("Down from 900 the week before.");
    expect(note["open-rate"]).toBe("Was 41% the period before.");
    expect(note.blocklists).toBe("2 listings in the last 90 days. Delisted 9 days ago.");
  });
});
