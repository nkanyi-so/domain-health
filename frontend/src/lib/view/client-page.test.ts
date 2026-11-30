import { describe, expect, it } from "vitest";
import { demoClientPage } from "@/data/demo-states";
import type { ClientPage } from "../api-types";
import { FALLBACK } from "../fallback";
import {
  afterClick,
  clickAnnouncement,
  handledDates,
  handledItems,
  isHealthy,
  movedUpLine,
  pageSummary,
  ticksLine,
} from "./client-page";

const CLICK = new Date("2026-11-20T09:00:00Z");

function six(): ClientPage {
  const view = demoClientPage("handled-one");
  if (view.kind !== "snapshot") {
    throw new Error("not a snapshot");
  }
  // The same page before its one click.
  return afterClick(view.page, view.page.snapshot.ranked[0].id, "reopen", CLICK);
}

describe("marking a risk handled", () => {
  it("moves it out of the list and into the handled list, with its dates", () => {
    const page = FALLBACK.snapshots["oakhaven-outfitters"];
    const [first, second] = page.snapshot.ranked;
    const next = afterClick(page, first.id, "handled", CLICK);

    expect(next.snapshot.visible.map((risk) => risk.id)).toEqual([second.id]);
    expect(handledItems(next)).toEqual([
      { risk: first, dates: "Handled 20 Nov. Hidden until 20 Dec." },
    ]);
    expect(clickAnnouncement(next, first.id, "handled")).toBe(
      "Marked handled. Hidden until 20 Dec.",
    );
    expect(pageSummary(next)).toBe(
      "Nothing to fix. One suggestion to look at. Checked 4 Jan 2026 at 06:00 UTC.",
    );
    // The page it was made from is not changed: a failed save puts it back.
    expect(page.snapshot.visible).toHaveLength(2);
    expect(page.handled).toEqual({});
  });

  it("brings the sixth risk into the list and says so", () => {
    const page = six();
    expect(page.snapshot.visible).toHaveLength(5);
    expect(movedUpLine(page)).toBeNull();

    const next = afterClick(page, page.snapshot.ranked[0].id, "handled", CLICK);

    expect(next.snapshot.visible).toHaveLength(5);
    expect(next.snapshot.visible.at(-1)?.id).toBe(page.snapshot.ranked[5].id);
    expect(movedUpLine(next)).toBe("1 handled. The next risk moved into the list.");
    expect(pageSummary(next)).toBe(
      "Nothing to fix. Five suggestions to look at. Checked 20 Nov 2026 at 06:00 UTC.",
    );
  });

  it("reopen puts the risk back in its place", () => {
    const page = six();
    const id = page.snapshot.ranked[2].id;
    const back = afterClick(afterClick(page, id, "handled", CLICK), id, "reopen", CLICK);

    expect(back.snapshot.visible.map((risk) => risk.id)).toEqual(
      page.snapshot.visible.map((risk) => risk.id),
    );
    expect(back.handled).toEqual({});
    expect(clickAnnouncement(back, id, "reopen")).toBe("Reopened.");
  });

  it("never touches the fixes", () => {
    const page = FALLBACK.snapshots["northwind-cycles"];
    const next = afterClick(page, page.snapshot.ranked[0].id, "handled", CLICK);

    expect(next.snapshot.fixes).toEqual(page.snapshot.fixes);
  });
});

describe("the line under a client's name", () => {
  it("says what there is to do, then when it was checked", () => {
    const summaries = Object.fromEntries(
      Object.entries(FALLBACK.snapshots).map(([id, page]) => [id, pageSummary(page)]),
    );
    const checked = "Checked 4 Jan 2026 at 06:00 UTC.";

    // A key not found at the common places is something to confirm, not a confirmed fault.
    expect(summaries["northwind-cycles"]).toBe(`One thing to fix and one to confirm. ${checked}`);
    expect(summaries["copperkettle-kitchen"]).toBe(`Two things to fix. ${checked}`);
    expect(summaries["willowmere-pets"]).toBe(
      `Nothing to fix. One suggestion to look at. ${checked}`,
    );
    expect(summaries["harbourlight-books"]).toBe(`Everything checks out. ${checked}`);
  });

  it("does not call a client clear when the model's answer was dropped", () => {
    const page = FALLBACK.snapshots["harbourlight-books"];
    const dropped: ClientPage = {
      ...page,
      snapshot: { ...page.snapshot, risks_status: "unavailable" },
    };

    expect(pageSummary(dropped)).toBe("Nothing to fix. Checked 4 Jan 2026 at 06:00 UTC.");
  });
});

describe("the page's words", () => {
  it("writes a mark's dates without the year", () => {
    expect(handledDates({ handled_at: "2026-11-20T09:00:00Z", until: "2026-12-20" })).toBe(
      "Handled 20 Nov. Hidden until 20 Dec.",
    );
  });

  it("says whose ticks these are", () => {
    expect(ticksLine(false)).toBe(
      "Only you see these ticks. They reset a day after your first one.",
    );
    expect(ticksLine(true)).toBe(
      "These ticks are on the shared list. Visitors do not see it: each has a list of their own.",
    );
  });

  it("calls a client healthy only when both lists are empty and nothing is handled", () => {
    const quiet = FALLBACK.snapshots["harbourlight-books"];
    const risky = FALLBACK.snapshots["willowmere-pets"];
    const allHandled = afterClick(risky, risky.snapshot.ranked[0].id, "handled", CLICK);

    expect(isHealthy(quiet)).toBe(true);
    expect(isHealthy(risky)).toBe(false);
    // No fix and no visible risk, but one was handled: not the healthy band.
    expect(allHandled.snapshot.visible).toHaveLength(0);
    expect(isHealthy(allHandled)).toBe(false);
  });
});
