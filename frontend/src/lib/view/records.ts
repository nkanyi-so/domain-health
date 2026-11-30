// The three records as someone who is not a specialist reads them: a plain name, one line saying
// what the record is for, one line saying what was found, and one of three states. Everything
// here is worked out from what the checks returned and the rules' fix list; nothing is fetched.

import type {
  CheckResults,
  DkimFinding,
  DmarcFinding,
  Fix,
  FixType,
  SpfFinding,
  Unavailable,
} from "../api-types";
import { type CheckRow, checkRows, fixSource } from "./checks";
import { formatCount, plural } from "./format";

export type RecordId = "spf" | "dkim" | "dmarc";

/** Fine (a tick), needs confirming (a "?") or needs fixing (a "!"). */
export type Mark = "ok" | "confirm" | "fix";

export interface RecordCopy {
  /** The plain name: "Permitted senders". */
  title: string;
  /** The record's own name: "SPF". */
  tag: string;
  /** One line: what the record is for. */
  what: string;
  /** The tooltip beside the name. */
  tip: string;
  /** "What this record is", in the opened row. */
  explain: string;
}

export const RECORD_COPY: Readonly<Record<RecordId, RecordCopy>> = {
  spf: {
    title: "Permitted senders",
    tag: "SPF",
    what: "Who is allowed to send email as this domain.",
    tip: "SPF is a public list of the services allowed to send email as this domain. When a message arrives from anywhere else, the inbox treats it with suspicion.",
    explain:
      "Every domain can publish a list of the services that may send email in its name, such as its email provider or its newsletter tool. Inboxes check each incoming message against that list. A service that is missing from it looks like an impostor, and a name you do not recognise on it may be one.",
  },
  dkim: {
    title: "Signature",
    tag: "DKIM",
    what: "A seal that proves a message is genuine and unchanged.",
    tip: "DKIM adds a hidden seal to every message. The inbox uses a key published by the domain to confirm the email really came from it and was not altered on the way.",
    explain:
      "Each sending service seals its messages, and the domain publishes the key that checks the seal. If the seal checks out, the inbox knows the message is genuine and was not changed in transit. Without a key, there is nothing to check against.",
  },
  dmarc: {
    title: "Spoofing policy",
    tag: "DMARC",
    what: "What inboxes should do with email that fails the two checks.",
    tip: "DMARC is the instruction a domain gives to inboxes: when a message fails the sender list and the seal, deliver it anyway, send it to spam, or refuse it. It can also ask for reports on who is sending as the domain.",
    explain:
      "The first two records let an inbox test a message. This one says what to do when the test fails: deliver it anyway, send it to spam, or refuse it. Without a policy, forged email in the domain's name can still get through.",
  },
};

/** The rule's limit on SPF lookups (`SPF_LOOKUP_LIMIT` in backend/src/domain_health/rules.py). */
export const SPF_LOOKUP_LIMIT = 10;
/** A key under this is too short (`DKIM_MIN_KEY_BITS` in the same file). */
export const DKIM_MIN_KEY_BITS = 1024;

const RECORD_OF_FIX: Readonly<Record<FixType, RecordId | null>> = {
  spf_missing: "spf",
  spf_multiple: "spf",
  spf_invalid: "spf",
  spf_too_many_lookups: "spf",
  spf_plus_all: "spf",
  dkim_missing: "dkim",
  dkim_weak_key: "dkim",
  dmarc_missing: "dmarc",
  dmarc_invalid: "dmarc",
  blocklist_listed: null,
  complaint_rate_over_limit: null,
  bounce_rate_over_limit: null,
};

/** The record a fix is about, or null for a fix read from the figures. */
export function recordOfFix(type: FixType): RecordId | null {
  return RECORD_OF_FIX[type];
}

/**
 * A fix's state. Every fix needs fixing but one: a key that was not found at the common places
 * may sit at a place the check did not try, so that one needs confirming.
 */
export function markOfFix(type: FixType): Mark {
  return type === "dkim_missing" ? "confirm" : "fix";
}

export type SenderTone = "plain" | "warn" | "bad";

/** One entry on a record's list: a service that may send, or a key that signs. */
export interface Sender {
  /** The entry as the record writes it: "_spf.mailbarrow.example", "s1._domainkey". */
  name: string;
  /** What kind of entry it is, in plain words. */
  kind: string;
  /** "Listed", "Key found", "Not recognised", "Too short". */
  state: string;
  tone: SenderTone;
}

/** The exact record to add to DNS, shown in a block with a Copy button. */
export interface PublishRecord {
  heading: string;
  type: "TXT";
  host: string;
  value: string;
  /** What to change before using it, if anything. */
  note: string | null;
}

export interface Instruction {
  text: string;
  /** "From DNS" or "From seeded figures". */
  source: string;
}

export function instructionOf(fix: Fix): Instruction {
  return { text: fix.instruction, source: fixSource(fix) };
}

export interface RecordView {
  id: RecordId;
  copy: RecordCopy;
  mark: Mark;
  /** One line a non-specialist can read: "1 sender listed.", "No policy published." */
  summary: string;
  /** "What we found": the check's own notes, as sentences. */
  found: string[];
  /** "What to do": the rules' instructions for this record, word for word, each with its source. */
  todo: Instruction[];
  /** "Who can send" or "Who signs", and its entries. Null when there is nothing to list. */
  senders: { label: string; entries: Sender[] } | null;
  publish: PublishRecord | null;
  /** The record as published. Untrusted text: only ever rendered as text. */
  records: string[];
  foundAt: string | null;
}

function isUnavailable(finding: object): finding is Unavailable {
  return "reason" in finding;
}

function fixesOf(id: RecordId, fixes: readonly Fix[]): Fix[] {
  return fixes.filter((fix) => RECORD_OF_FIX[fix.type] === id);
}

function markOf(row: CheckRow, mine: readonly Fix[]): Mark {
  if (row.state === "ok") {
    return "ok";
  }
  if (row.state === "not-made" || mine.length === 0) {
    return "confirm";
  }
  return mine.some((fix) => markOfFix(fix.type) === "fix") ? "fix" : "confirm";
}

const NOT_CHECKED = "Not checked. The lookup did not finish.";

const SPF_KINDS: Readonly<Record<string, string>> = {
  include: "Another sender's list, included in this one",
  a: "The domain's own address",
  mx: "The domain's own mail servers",
  ip4: "An IP address or range",
  ip6: "An IP address or range",
  exists: "A lookup that decides per message",
  ptr: "A reverse lookup",
  redirect: "Another domain's list, used in place of this one",
};

/**
 * The entries of one SPF record, in the order written. `all` and the explanation modifier are
 * not senders, so they are left out. A term that is not one of SPF's own is listed as not
 * recognised: the check reports it as a problem too.
 */
export function spfSenders(record: string): Sender[] {
  const terms = record.trim().split(/\s+/).slice(1);
  const senders: Sender[] = [];
  for (const term of terms) {
    const bare = term.replace(/^[+\-~?]/, "");
    const [head, ...rest] = bare.split(/[:=]/);
    const name = head.toLowerCase().split("/")[0];
    if (name === "all" || name === "exp" || bare === "") {
      continue;
    }
    const value = rest.join(":");
    const kind = Object.hasOwn(SPF_KINDS, name) ? SPF_KINDS[name] : null;
    senders.push(
      kind
        ? { name: value || bare, kind, state: "Listed", tone: "plain" }
        : {
            name: bare,
            kind: "Not a kind of entry SPF has",
            state: "Not recognised",
            tone: "warn",
          },
    );
  }
  return senders;
}

function spfSummary(finding: SpfFinding, senders: readonly Sender[]): string {
  const { check } = finding;
  if (check.record_count === 0) {
    return "No list published.";
  }
  if (check.record_count > 1) {
    return `${formatCount(check.record_count)} lists published, where only one is allowed.`;
  }
  if (!check.valid) {
    return "The list has a mistake, so inboxes cannot read it.";
  }
  if (check.all_qualifier === "+all") {
    return "Anyone may send as this domain.";
  }
  if (check.lookup_count !== null && check.lookup_count > SPF_LOOKUP_LIMIT) {
    return `The list needs ${formatCount(check.lookup_count)} lookups. Inboxes stop at ${SPF_LOOKUP_LIMIT}.`;
  }
  return senders.length === 0
    ? "No sender is listed, so no one may send as this domain."
    : `${plural(senders.length, "sender", "senders")} listed.`;
}

function spfPublish(finding: SpfFinding): PublishRecord | null {
  const records = finding.records ?? [];
  if (finding.check.all_qualifier !== "+all" || records.length !== 1) {
    return null;
  }
  const value = records[0].replace(/(^|\s)\+all(?=\s|$)/i, "$1~all");
  return value === records[0]
    ? null
    : {
        heading: "Replace the record with this",
        type: "TXT",
        host: "@",
        value,
        note: "The same record with +all changed to ~all.",
      };
}

function spf(finding: SpfFinding, row: CheckRow, fixes: readonly Fix[]): RecordView {
  const mine = fixesOf("spf", fixes);
  const records = finding.records ?? [];
  const entries = records.length === 1 ? spfSenders(records[0]) : [];
  return {
    id: "spf",
    copy: RECORD_COPY.spf,
    mark: markOf(row, mine),
    summary: spfSummary(finding, entries),
    found: row.notes,
    todo: mine.map(instructionOf),
    senders: entries.length > 0 ? { label: "Who can send", entries } : null,
    publish: spfPublish(finding),
    records,
    foundAt: null,
  };
}

function dkim(finding: DkimFinding, row: CheckRow, fixes: readonly Fix[]): RecordView {
  const mine = fixesOf("dkim", fixes);
  const keys: Sender[] = finding.check.keys.map((key) => {
    const short = key.key_bits < DKIM_MIN_KEY_BITS;
    return {
      name: `${key.selector}._domainkey`,
      kind: `RSA key, ${formatCount(key.key_bits)} bits`,
      state: short ? "Too short" : "Key found",
      tone: short ? "bad" : "plain",
    };
  });
  const others: Sender[] = (finding.other_keys ?? []).map((selector) => ({
    name: `${selector}._domainkey`,
    kind: "A key that is not RSA",
    state: "Key found",
    tone: "plain",
  }));
  const entries = [...keys, ...others];
  const summary =
    entries.length === 0
      ? "No signing key found in the usual places."
      : keys.some((key) => key.tone === "bad")
        ? "A signing key is too short."
        : `${plural(entries.length, "signing key", "signing keys")} found.`;
  return {
    id: "dkim",
    copy: RECORD_COPY.dkim,
    mark: markOf(row, mine),
    summary,
    found: row.notes,
    todo: mine.map(instructionOf),
    senders: entries.length > 0 ? { label: "Who signs", entries } : null,
    publish: null,
    records: [],
    foundAt: null,
  };
}

function dmarcSummary(finding: DmarcFinding): string {
  const { check } = finding;
  if (!check.present) {
    return "No policy published.";
  }
  if (!check.valid) {
    return "The policy has a mistake, so inboxes cannot read it.";
  }
  const part =
    check.pct !== null && check.pct < 100 ? ` It covers ${String(check.pct)}% of email.` : "";
  switch (check.policy) {
    case "reject":
      return `Enforced. Email that fails is refused.${part}`;
    case "quarantine":
      return `Enforced. Email that fails goes to spam.${part}`;
    default:
      return "Monitor only. Email that fails is still delivered.";
  }
}

function dmarcPublish(finding: DmarcFinding, domain: string): PublishRecord | null {
  if (finding.check.present) {
    return null;
  }
  // What the rule asks for: "starting at p=none with a reporting address".
  return {
    heading: "Add this to the domain's DNS",
    type: "TXT",
    host: "_dmarc",
    value: `v=DMARC1; p=none; rua=mailto:dmarc-reports@${domain}`,
    note: "Change the address to a mailbox you read: the reports go there.",
  };
}

function dmarc(
  finding: DmarcFinding,
  row: CheckRow,
  fixes: readonly Fix[],
  domain: string,
): RecordView {
  const mine = fixesOf("dmarc", fixes);
  return {
    id: "dmarc",
    copy: RECORD_COPY.dmarc,
    mark: markOf(row, mine),
    summary: dmarcSummary(finding),
    found: row.notes,
    todo: mine.map(instructionOf),
    senders: null,
    publish: dmarcPublish(finding, domain),
    records: row.records,
    foundAt: row.foundAt,
  };
}

function notChecked(id: RecordId, row: CheckRow): RecordView {
  return {
    id,
    copy: RECORD_COPY[id],
    mark: "confirm",
    summary: NOT_CHECKED,
    found: row.notes,
    todo: [],
    senders: null,
    publish: null,
    records: [],
    foundAt: null,
  };
}

/** The three records, in order: permitted senders, signature, spoofing policy. */
export function recordViews(checks: CheckResults, fixes: readonly Fix[]): RecordView[] {
  const [spfRow, dkimRow, dmarcRow] = checkRows(checks, fixes);
  return [
    isUnavailable(checks.spf) ? notChecked("spf", spfRow) : spf(checks.spf, spfRow, fixes),
    isUnavailable(checks.dkim) ? notChecked("dkim", dkimRow) : dkim(checks.dkim, dkimRow, fixes),
    isUnavailable(checks.dmarc)
      ? notChecked("dmarc", dmarcRow)
      : dmarc(checks.dmarc, dmarcRow, fixes, checks.domain),
  ];
}

const COUNT_WORDS = [
  "no",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

/** "one", "twelve"; a count past twelve in figures. */
export function countWord(count: number): string {
  return COUNT_WORDS[count] ?? formatCount(count);
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function capitalWord(count: number): string {
  return capital(countWord(count));
}

/**
 * One sentence for what there is to do: "Two things to fix and one to confirm.", "One thing to
 * fix.", "Nothing is broken. One thing to confirm.", "Everything checks out."
 */
export function verdict(toFix: number, toConfirm: number): string {
  if (toFix === 0 && toConfirm === 0) {
    return "Everything checks out.";
  }
  if (toFix === 0) {
    return `Nothing is broken. ${capitalWord(toConfirm)} ${toConfirm === 1 ? "thing" : "things"} to confirm.`;
  }
  const fix = `${capitalWord(toFix)} ${toFix === 1 ? "thing" : "things"} to fix`;
  return toConfirm === 0 ? `${fix}.` : `${fix} and ${countWord(toConfirm)} to confirm.`;
}

/** How many marks say "fix" and how many say "confirm". */
export function countMarks(marks: readonly Mark[]): { toFix: number; toConfirm: number } {
  return {
    toFix: marks.filter((mark) => mark === "fix").length,
    toConfirm: marks.filter((mark) => mark === "confirm").length,
  };
}

/**
 * Fixes in the order the page lists them: what needs fixing first, then what needs confirming.
 * Within each the rules' own order is kept.
 */
export function actionOrder<T extends { type: FixType }>(fixes: readonly T[]): T[] {
  return [
    ...fixes.filter((fix) => markOfFix(fix.type) === "fix"),
    ...fixes.filter((fix) => markOfFix(fix.type) === "confirm"),
  ];
}

/**
 * The row that starts open: the first that needs fixing or confirming. A row that is fine starts
 * closed, so when nothing needs action every row does.
 */
export function firstToOpen(views: readonly RecordView[]): RecordId | null {
  return views.find((view) => view.mark !== "ok")?.id ?? null;
}

/** A fix as a row of its own, under "Needs action": what to do, in a few words. */
export const FIX_ACTION: Readonly<Record<FixType, string>> = {
  spf_missing: "Publish a list of permitted senders",
  spf_multiple: "Merge the lists of permitted senders into one",
  spf_invalid: "Correct the list of permitted senders",
  spf_too_many_lookups: "Shorten the list of permitted senders",
  spf_plus_all: "Stop anyone sending as this domain",
  dkim_missing: "Confirm how this domain signs email",
  dkim_weak_key: "Replace the short signing key",
  dmarc_missing: "Publish a spoofing policy",
  dmarc_invalid: "Correct the spoofing policy",
  blocklist_listed: "Get the domain off the blocklist",
  complaint_rate_over_limit: "Bring complaints under the limit",
  bounce_rate_over_limit: "Bring bounces under the limit",
};

/** A fix in a few words, as a client's line in the list says it. */
export const FIX_CLAUSE: Readonly<Record<FixType, string>> = {
  spf_missing: "no list of permitted senders",
  spf_multiple: "more than one list of permitted senders, where only one is allowed",
  spf_invalid: "a mistake breaks the list of permitted senders",
  spf_too_many_lookups: "the list of permitted senders is too long for inboxes to read",
  spf_plus_all: "anyone may send as this domain",
  dkim_missing: "signing needs confirming",
  dkim_weak_key: "the signing key is too short",
  dmarc_missing: "no spoofing policy",
  dmarc_invalid: "a mistake breaks the spoofing policy",
  blocklist_listed: "the domain is on a blocklist",
  complaint_rate_over_limit: "complaints are over the limit",
  bounce_rate_over_limit: "bounces are over the limit",
};

/** "No spoofing policy, and signing needs confirming." */
export function fixesSentence(types: readonly FixType[]): string {
  const set = new Set(actionOrder(types.map((type) => ({ type }))).map((fix) => fix.type));
  if (set.size === 2 && set.has("complaint_rate_over_limit") && set.has("bounce_rate_over_limit")) {
    return "Complaints and bounces are both over the limit.";
  }
  const clauses = [...set].map((type) => FIX_CLAUSE[type]);
  if (clauses.length === 0) {
    return "";
  }
  const last = clauses.length > 1 ? `, and ${clauses[clauses.length - 1]}` : "";
  const head = clauses.length > 1 ? clauses.slice(0, -1).join(", ") : clauses[0];
  return `${capital(head)}${last}.`;
}
