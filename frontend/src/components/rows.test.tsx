import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEMO_RESULT } from "@/data/demo-states";
import { FALLBACK } from "@/lib/fallback";
import { type RecordView, recordViews } from "@/lib/view/records";
import { RecordRow } from "./rows";

function row(view: RecordView, open: boolean): string {
  return renderToStaticMarkup(
    <RecordRow view={view} seeded={false} open={open} onToggle={() => undefined} />,
  );
}

/** How many times a piece of text is drawn. */
function count(html: string, text: string): number {
  return html.split(text).length - 1;
}

// Northwind's list of permitted senders has one entry: _spf.mailbarrow.example.
const { snapshot } = FALLBACK.snapshots["northwind-cycles"];
const [spf] = recordViews(snapshot.checks, snapshot.fixes);
const SENDER = "_spf.mailbarrow.example";

describe("a record's row", () => {
  it("has a list of senders to show", () => {
    expect(spf.senders?.entries.map((entry) => entry.name)).toEqual([SENDER]);
  });

  it("closed: the senders are chips, and the full list is not drawn", () => {
    const html = row(spf, false);

    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("chip chip-mono");
    expect(count(html, `>${SENDER}<`)).toBe(1);
    expect(html).not.toContain("Who can send");
  });

  it("open: the full list takes the chips' place, so each sender is listed once", () => {
    const html = row(spf, true);

    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("Who can send");
    expect(html).not.toContain("chip chip-mono");
    expect(html).not.toContain("chip-more");
    // Once in the list. The record as published holds the name too, inside a longer line.
    expect(count(html, `>${SENDER}<`)).toBe(1);
  });

  it("with more senders than chips, the closed row counts the rest and the open row lists all", () => {
    // No seeded client lists more than four, so this row's list is written here.
    const names = ["one", "two", "three", "four", "five", "six"].map((n) => `${n}.example`);
    const long: RecordView = {
      ...spf,
      senders: {
        label: "Who can send",
        entries: names.map((name) => ({ name, kind: "A list", state: "Listed", tone: "plain" })),
      },
    };

    const closed = row(long, false);
    expect(count(closed, "chip chip-mono")).toBe(4);
    expect(closed).toContain(`+${names.length - 4} more`);

    const opened = row(long, true);
    expect(opened).not.toContain("more</li>");
    for (const name of names) {
      expect(count(opened, `>${name}<`)).toBe(1);
    }
  });

  it("keeps its one-line summary open or closed", () => {
    expect(row(spf, false)).toContain("1 sender listed.");
    expect(row(spf, true)).toContain("1 sender listed.");
  });

  it("with no list, has no chips either way", () => {
    const [sample] = recordViews(DEMO_RESULT.checks, DEMO_RESULT.fixes);

    expect(sample.senders).toBeNull();
    expect(row(sample, false)).not.toContain("chip");
    expect(row(sample, true)).not.toContain("chip");
  });
});
