import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_RESULT } from "@/data/demo-states";
import type { CheckResults, Fix } from "../api-types";
import { FALLBACK } from "../fallback";
import { SAMPLE_ADDRESS, SAMPLE_CLIENT } from "./live-check";
import {
  DKIM_MIN_KEY_BITS,
  type Mark,
  RECORD_COPY,
  type RecordView,
  SPF_LOOKUP_LIMIT,
  countMarks,
  firstToOpen,
  markOfFix,
  recordViews,
  spfSenders,
  verdict,
} from "./records";

function viewsOf(id: string): RecordView[] {
  const { snapshot } = FALLBACK.snapshots[id];
  return recordViews(snapshot.checks, snapshot.fixes);
}

function marks(id: string): Mark[] {
  return viewsOf(id).map((view) => view.mark);
}

describe("the three states of a record", () => {
  it("is fine, to confirm or to fix, for each seeded client's three records", () => {
    expect(marks("harbourlight-books")).toEqual(["ok", "ok", "ok"]);
    // No key at the common places may be a key somewhere else: to confirm, not to fix.
    expect(marks("northwind-cycles")).toEqual(["ok", "confirm", "fix"]);
    expect(marks("copperkettle-kitchen")).toEqual(["fix", "fix", "ok"]);
    expect(marks("driftwood-coffee")).toEqual(["fix", "ok", "ok"]);
    expect(marks("fernhollow-garden")).toEqual(["ok", "ok", "fix"]);
  });

  it("marks every fix but a key not found as something to fix", () => {
    const types = Object.values(FALLBACK.snapshots).flatMap((page) =>
      page.snapshot.fixes.map((fix) => fix.type),
    );

    for (const type of types) {
      expect(markOfFix(type)).toBe(type === "dkim_missing" ? "confirm" : "fix");
    }
  });

  it("never reads a check that was not made as fine or as a fault", () => {
    const checks: CheckResults = {
      ...FALLBACK.snapshots["harbourlight-books"].snapshot.checks,
      dmarc: { reason: "the lookup did not answer in time" },
    };
    const [, , dmarc] = recordViews(checks, []);

    expect(dmarc.mark).toBe("confirm");
    expect(dmarc.summary).toBe("Not checked. The lookup did not finish.");
    expect(dmarc.publish).toBeNull();
  });
});

describe("a record's one line", () => {
  const line = (id: string): string[] => viewsOf(id).map((view) => view.summary);

  it("says what was found in words a non-specialist can read", () => {
    expect(line("harbourlight-books")).toEqual([
      "1 sender listed.",
      "1 signing key found.",
      "Enforced. Email that fails is refused.",
    ]);
    expect(line("northwind-cycles")).toEqual([
      "1 sender listed.",
      "No signing key found in the usual places.",
      "No policy published.",
    ]);
    expect(line("copperkettle-kitchen")).toEqual([
      "Anyone may send as this domain.",
      "A signing key is too short.",
      "Monitor only. Email that fails is still delivered.",
    ]);
    expect(line("driftwood-coffee")[0]).toBe("No list published.");
    expect(line("driftwood-coffee")[2]).toBe(
      "Enforced. Email that fails goes to spam. It covers 50% of email.",
    );
    expect(line("inkwell-and-vine")[0]).toBe("2 lists published, where only one is allowed.");
    expect(line("tamberline-travel")[0]).toBe("The list has a mistake, so inboxes cannot read it.");
    expect(line("fernhollow-garden")[2]).toBe(
      "The policy has a mistake, so inboxes cannot read it.",
    );
  });

  it("gives the lookup count the check read, beside the rule's limit", () => {
    const { spf } = FALLBACK.snapshots["brindle-and-oak"].snapshot.checks;
    const count = "check" in spf ? spf.check.lookup_count : null;

    expect(count).toBeGreaterThan(SPF_LOOKUP_LIMIT);
    expect(line("brindle-and-oak")[0]).toBe(
      `The list needs ${count} lookups. Inboxes stop at ${SPF_LOOKUP_LIMIT}.`,
    );
  });

  it("holds the limits the backend's rules hold", () => {
    const rules = readFileSync(
      resolve(__dirname, "../../../../backend/src/domain_health/rules.py"),
      "utf8",
    );

    expect(rules).toContain(`SPF_LOOKUP_LIMIT = ${SPF_LOOKUP_LIMIT}\n`);
    expect(rules).toContain(`DKIM_MIN_KEY_BITS = ${DKIM_MIN_KEY_BITS}\n`);
  });

  it("has a name, a line and a tooltip for each record", () => {
    expect(Object.values(RECORD_COPY).map((copy) => [copy.title, copy.tag])).toEqual([
      ["Permitted senders", "SPF"],
      ["Signature", "DKIM"],
      ["Spoofing policy", "DMARC"],
    ]);
    for (const copy of Object.values(RECORD_COPY)) {
      expect(copy.tip.startsWith(`${copy.tag} `)).toBe(true);
      expect(copy.what.endsWith(".")).toBe(true);
      // Plain English: no em dash anywhere in the interface's own words.
      expect(`${copy.tip}${copy.what}${copy.explain}`).not.toContain("—");
    }
  });
});

describe("what an opened record holds", () => {
  it("lists who can send from the record's own entries, and who signs from the keys", () => {
    const [spf, dkim] = viewsOf("brindle-and-oak");

    expect(spf.senders?.label).toBe("Who can send");
    expect(spf.senders?.entries.map((entry) => entry.name)).toEqual([
      "_spf.mailbarrow.example",
      "_spf.sendwillow.example",
      "_spf.inboxorchard.example",
      "mx",
    ]);
    expect(dkim.senders).toEqual({
      label: "Who signs",
      entries: [
        { name: "s1._domainkey", kind: "RSA key, 2,048 bits", state: "Key found", tone: "plain" },
      ],
    });
  });

  it("leaves out `all`, and says so when an entry is not one SPF has", () => {
    expect(spfSenders("v=spf1 -all")).toEqual([]);
    expect(spfSenders("v=spf1 ip4:192.0.2.40 +all")).toEqual([
      { name: "192.0.2.40", kind: "An IP address or range", state: "Listed", tone: "plain" },
    ]);
    expect(spfSenders("v=spf1 ip6:2001:db8::/32 a/24 ~all").map((entry) => entry.name)).toEqual([
      "2001:db8::/32",
      "a/24",
    ]);
    const [, wrong] = viewsOf("tamberline-travel")[0].senders?.entries ?? [];
    expect(wrong).toMatchObject({
      name: "ipv4:198.51.100.77",
      state: "Not recognised",
      tone: "warn",
    });
  });

  it("flags a key under the rule's length", () => {
    const [, dkim] = viewsOf("copperkettle-kitchen");

    expect(dkim.senders?.entries[0]).toMatchObject({ state: "Too short", tone: "bad" });
  });

  it("gives the exact record to add when the rule's instruction fixes its value", () => {
    const [, , dmarc] = viewsOf("northwind-cycles");
    const fix = FALLBACK.snapshots["northwind-cycles"].snapshot.fixes.find(
      (entry): entry is Fix => entry.type === "dmarc_missing",
    );

    // The rule's own words are what the block's value carries out.
    expect(fix?.instruction).toBe(
      "Publish a DMARC record for this domain, starting at p=none with a reporting address.",
    );
    expect(dmarc.publish).toEqual({
      heading: "Add this to the domain's DNS",
      type: "TXT",
      host: "_dmarc",
      value: "v=DMARC1; p=none; rua=mailto:dmarc-reports@northwind-cycles.example",
      note: "Change the address to a mailbox you read: the reports go there.",
    });
    expect(dmarc.todo).toEqual([{ text: fix?.instruction, source: "From DNS" }]);
  });

  it("gives the same record with +all changed, and nothing where the value is not known", () => {
    const [spf] = viewsOf("copperkettle-kitchen");

    expect(spf.publish?.value).toBe("v=spf1 ip4:192.0.2.40 ~all");
    expect(spf.publish?.host).toBe("@");
    // A missing SPF record has no one right value: it depends on who sends.
    expect(viewsOf("driftwood-coffee")[0].publish).toBeNull();
    expect(viewsOf("harbourlight-books").map((view) => view.publish)).toEqual([null, null, null]);
  });

  it("keeps the record as published, and the check's own notes", () => {
    const [spf, , dmarc] = viewsOf("fernhollow-garden");

    expect(spf.records).toEqual(["v=spf1 include:_spf.postfinch.example -all"]);
    expect(dmarc.found).toEqual(["p=monitor is not one of none, quarantine, reject."]);
    expect(viewsOf("inkwell-and-vine")[0].records).toHaveLength(2);
  });
});

describe("the sentence over a result", () => {
  it("counts what is to fix and what is to confirm", () => {
    expect(verdict(0, 0)).toBe("Everything checks out.");
    expect(verdict(1, 0)).toBe("One thing to fix.");
    expect(verdict(2, 1)).toBe("Two things to fix and one to confirm.");
    expect(verdict(0, 1)).toBe("Nothing is broken. One thing to confirm.");
    expect(verdict(0, 2)).toBe("Nothing is broken. Two things to confirm.");
    expect(countMarks(["ok", "confirm", "fix", "fix"])).toEqual({ toFix: 2, toConfirm: 1 });
  });

  it("opens the first record that needs action, and none when all are fine", () => {
    // Northwind: senders fine, signature to confirm, policy to fix. The first of the two opens.
    expect(viewsOf("northwind-cycles").map((view) => view.mark)).toEqual(["ok", "confirm", "fix"]);
    expect(firstToOpen(viewsOf("northwind-cycles"))).toBe("dkim");
    // A row to fix opens as readily as one to confirm.
    expect(firstToOpen(viewsOf("driftwood-coffee"))).toBe("spf");
    // Harbourlight: all three fine, so every row starts closed.
    expect(viewsOf("harbourlight-books").map((view) => view.mark)).toEqual(["ok", "ok", "ok"]);
    expect(firstToOpen(viewsOf("harbourlight-books"))).toBeNull();
    expect(firstToOpen([])).toBeNull();
  });

  it("opens the sample result at its one row to confirm", () => {
    expect(firstToOpen(recordViews(DEMO_RESULT.checks, DEMO_RESULT.fixes))).toBe("dkim");
  });

  it("reads the sample result: one thing to confirm", () => {
    const views = recordViews(DEMO_RESULT.checks, DEMO_RESULT.fixes);
    const counts = countMarks(views.map((view) => view.mark));

    expect(views.map((view) => view.mark)).toEqual(["ok", "confirm", "ok"]);
    expect(verdict(counts.toFix, counts.toConfirm)).toBe(
      "Nothing is broken. One thing to confirm.",
    );
    expect(views[0].summary).toBe("No sender is listed, so no one may send as this domain.");
    expect(SAMPLE_ADDRESS).toBe("/?domain=example.com&demo=result");
  });

  it("sends 'See a full client' to a seeded client with both fixes and suggestions", () => {
    const { snapshot } = FALLBACK.snapshots[SAMPLE_CLIENT];

    expect(snapshot.fixes.length).toBeGreaterThan(0);
    expect(snapshot.ranked.length).toBeGreaterThan(0);
  });
});
