"use client";

// Check a domain (`/`): the field and whatever the check came back with. The check itself is a
// POST to this site's own route, made only when the visitor presses "Check". An address that
// names a domain fills the field and nothing more, so a shared link, a prefetch or a crawler
// never spends one of a visitor's five checks or one of the day's 200.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import type { LiveCheckResult } from "@/lib/api-types";
import { formatTime } from "@/lib/view/format";
import {
  type LiveCheckView,
  NO_LOOKUP,
  REFUSAL_TITLE,
  SAMPLE_ADDRESS,
  SAMPLE_CLIENT,
  finishedAnnouncement,
  leaveStart,
  liveCheckView,
  lookingUp,
  takeStart,
} from "@/lib/view/live-check";
import {
  RECORD_COPY,
  type RecordId,
  countMarks,
  firstToOpen,
  recordViews,
  verdict,
} from "@/lib/view/records";
import { announce } from "./announcer";
import { Chevron } from "./icons";
import { Banner } from "./parts";
import { OpenRow, RecordRow } from "./rows";

/**
 * `live`: checks are made. `demo`: a fixed state is drawn and nothing is sent. `off`: the
 * backend cannot be reached, so the check is switched off.
 */
export type LiveCheckMode = "live" | "demo" | "off";

export interface LiveCheckProps {
  initialDomain: string;
  mode: LiveCheckMode;
  /** The state to draw in demo mode. */
  demoView?: LiveCheckView;
}

const RECORD_IDS: readonly RecordId[] = ["spf", "dkim", "dmarc"];

function firstView(props: LiveCheckProps): LiveCheckView {
  if (props.mode === "demo" && props.demoView) {
    return props.demoView;
  }
  if (props.mode === "off") {
    return { kind: "switched-off" };
  }
  return { kind: "idle" };
}

async function check(domain: string): Promise<LiveCheckView> {
  try {
    const response = await fetch("/api/live-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain }),
    });
    const body: unknown = await response.json().catch(() => null);
    return liveCheckView(response.status, body, domain, new Date());
  } catch {
    return { kind: "failed" };
  }
}

/** Leave word that the visitor asked for this domain, then open the live page for it. */
function startCheck(domain: string, go: (address: string) => void): void {
  try {
    leaveStart(window.sessionStorage, domain, Date.now());
  } catch {
    // Storage can be switched off; the page then waits for a second press.
  }
  go(`/?domain=${encodeURIComponent(domain)}`);
}

function SeeClients(): ReactElement {
  return (
    <Link href="/clients" className="link">
      See the clients
    </Link>
  );
}

function Running({ domain }: { domain: string }): ReactElement {
  return (
    <section className="mt-16" aria-labelledby="result-heading" aria-busy="true">
      <p className="t-small text-ink-2">{lookingUp(domain)} This takes a few seconds.</p>
      <h2 id="result-heading" className="t-verdict mt-1.5 mb-5">
        Looking up three records.
      </h2>
      <div className="hairline-list">
        {RECORD_IDS.map((id) => (
          <OpenRow
            key={id}
            mark="running"
            title={RECORD_COPY[id].title}
            tag={RECORD_COPY[id].tag}
            tip={RECORD_COPY[id].tip}
            what={RECORD_COPY[id].what}
            summary="Looking this up"
            open={false}
          />
        ))}
      </div>
    </section>
  );
}

function Result({
  result,
  ageLine,
}: {
  result: LiveCheckResult;
  ageLine: string | null;
}): ReactElement {
  const views = recordViews(result.checks, result.fixes);
  const [open, setOpen] = useState<RecordId | null>(() => firstToOpen(views));
  const { toFix, toConfirm } = countMarks(views.map((view) => view.mark));
  return (
    <section className="rise mt-16" aria-labelledby="result-heading">
      <p className="t-small flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-2">
        <span className="t-mono">{result.domain}</span>
        <span className="chip chip-live">Live DNS</span>
        <span>Checked at {formatTime(result.checked_at)}.</span>
      </p>
      <h2 id="result-heading" className="t-verdict mt-1.5 mb-5">
        {verdict(toFix, toConfirm)}
      </h2>
      {ageLine ? <p className="t-small -mt-3 mb-5 text-ink-2">{ageLine}</p> : null}
      <div className="hairline-list">
        {views.map((view) => (
          <RecordRow
            key={view.id}
            view={view}
            seeded={false}
            open={open === view.id}
            onToggle={() => setOpen(open === view.id ? null : view.id)}
          />
        ))}
      </div>
      <div className="aside-box mt-8">
        <p className="t-small min-w-0 flex-1 basis-72 text-ink-2">
          Records are half the picture. Reputation and sending figures need account access, so they
          are shown for the demo clients only, and so are AI suggestions.
        </p>
        <Link href={`/clients/${SAMPLE_CLIENT}`} className="link tap t-small font-medium">
          See a full client
        </Link>
      </div>
    </section>
  );
}

export function LiveCheck(props: LiveCheckProps): ReactElement {
  const { mode } = props;
  const [typed, setTyped] = useState(props.initialDomain);
  const [view, setView] = useState<LiveCheckView>(() => firstView(props));
  const router = useRouter();

  async function run(domain: string): Promise<void> {
    setView({ kind: "running", domain });
    announce(lookingUp(domain));
    const next = await check(domain);
    setView(next);
    if (next.kind === "result") {
      announce(finishedAnnouncement(next.result));
    }
  }

  // A press of "Check" in a demo state left a marker for this domain: take it, so it works
  // once, and start the check.
  const { initialDomain } = props;
  useEffect(() => {
    if (mode !== "live") {
      return;
    }
    let start = false;
    try {
      start = takeStart(window.sessionStorage, initialDomain, Date.now());
    } catch {
      // Storage can be switched off; the visitor presses the button here instead.
    }
    if (!start) {
      return;
    }
    let current = true;
    void Promise.resolve()
      .then(() => {
        if (current) {
          setView({ kind: "running", domain: initialDomain });
          announce(lookingUp(initialDomain));
        }
        return check(initialDomain);
      })
      .then((next) => {
        setView(next);
        if (next.kind === "result") {
          announce(finishedAnnouncement(next.result));
        }
      });
    return () => {
      current = false;
    };
  }, [mode, initialDomain]);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const domain = typed.trim();
    if (!domain || view.kind === "running") {
      return;
    }
    if (mode !== "live") {
      // A demo state never sends anything: leave it for the real page.
      if (mode === "demo") {
        startCheck(domain, (address) => router.push(address));
      }
      return;
    }
    window.history.replaceState(null, "", `/?domain=${encodeURIComponent(domain)}`);
    void run(domain);
  }

  const running = view.kind === "running";
  const refused = view.kind === "refused";
  const closed = view.kind === "cap-reached" || view.kind === "switched-off";
  const idle = view.kind === "idle";
  const describedBy = [
    refused ? "check-refused" : null,
    view.kind === "switched-off" ? "check-off" : null,
    "check-hint",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <form onSubmit={submit} noValidate className="mt-7">
        <div className="domain-field" data-invalid={refused ? "true" : undefined}>
          <input
            id="domain"
            name="domain"
            type="text"
            placeholder="yourdomain.com"
            aria-label="Domain to check"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={300}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            readOnly={running || closed}
            aria-invalid={refused ? "true" : undefined}
            aria-describedby={describedBy}
          />
          {running || closed ? (
            <button type="button" className="btn btn-primary" aria-disabled="true">
              {running ? "Checking" : "Check"}
            </button>
          ) : (
            <button type="submit" className="btn btn-primary">
              Check
            </button>
          )}
        </div>
      </form>

      {view.kind === "refused" ? (
        <div className="mt-3">
          <Banner tone="error" role="alert" id="check-refused" title={REFUSAL_TITLE}>
            <p>
              {view.message} {NO_LOOKUP}
            </p>
          </Banner>
        </div>
      ) : null}

      {view.kind === "rate-limited" ? (
        <div className="mt-3">
          <Banner tone="notice" role="alert" title="That is five checks in ten minutes.">
            <p>
              To keep the demo fair for everyone, wait a few minutes and try again. The twelve demo
              clients are open in the meantime. <SeeClients />
            </p>
          </Banner>
        </div>
      ) : null}

      {view.kind === "cap-reached" ? (
        <div className="mt-3">
          <Banner tone="notice" role="alert" title="Today's 200 checks are used up.">
            <p>
              This demo stops at 200 live checks a day. It opens again at 00:00 UTC. The twelve demo
              clients still work. <SeeClients />
            </p>
          </Banner>
        </div>
      ) : null}

      {view.kind === "failed" ? (
        <div className="mt-3">
          <Banner tone="error" role="alert" title="That check did not finish.">
            <p>Something went wrong on our side. Try again.</p>
          </Banner>
        </div>
      ) : null}

      <div className="t-small mt-1 flex flex-wrap items-center gap-x-4 text-ink-2">
        <span id="check-hint" className="tap">
          Live DNS lookups, nothing else.
        </span>
        {idle ? (
          <Link href={SAMPLE_ADDRESS} className="link tap">
            See a sample result
          </Link>
        ) : null}
      </div>
      {view.kind === "switched-off" ? (
        <p id="check-off" className="t-small text-ink-2">
          Switched off while the live service cannot be reached.
        </p>
      ) : null}

      {idle || view.kind === "switched-off" ? (
        <div className="mt-12">
          <Link href="/clients" className="row-link">
            <span>
              <span className="t-name block">Or see twelve demo clients, checked every day</span>
              <span className="t-small mt-1 block text-ink-2">
                The same checks, plus reputation and sending figures.
              </span>
            </span>
            <span className="row-count" />
            <Chevron />
          </Link>
        </div>
      ) : null}

      {running ? <Running domain={view.domain} /> : null}

      {view.kind === "result" ? (
        <Result key={view.result.checked_at} result={view.result} ageLine={view.ageLine} />
      ) : null}
    </div>
  );
}
