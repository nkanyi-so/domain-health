// A client's page (`/clients/[id]`): the name, one line saying what there is to do, then three
// sections. What the rules found and what the model suggests are told apart everywhere: a solid
// line and "Rule", a dashed line and "AI suggestion".

import Link from "next/link";
import type { ReactElement } from "react";
import { promptNumber } from "@/lib/view/evals";
import { formatDay } from "@/lib/view/format";
import { type ClientPageView, modelOutputFact } from "@/lib/view/screens";
import type { TabId } from "@/lib/view/tabs";
import { FallbackStrip, PageFrame } from "./chrome";
import { ClientTabs } from "./client-tabs";
import { BackChevron } from "./icons";
import { Banner, type Fact, Facts, PlaceholderBar } from "./parts";

function BackToClients(): ReactElement {
  return (
    <nav aria-label="Breadcrumb">
      <Link href="/clients" className="tap t-small text-ink-2">
        <BackChevron />
        Clients
      </Link>
    </nav>
  );
}

function SeededLine(): ReactElement {
  return (
    <p className="t-small measure text-ink-2">
      Seeded client. Its figures and its DNS answers are made up for this demo.{" "}
      <Link href="/about" className="link">
        About this demo
      </Link>
    </p>
  );
}

function Loading(): ReactElement {
  return (
    <div aria-busy="true" className="mt-4">
      <p className="t-lead text-ink-2">Loading this client&apos;s snapshot</p>
      <div aria-hidden="true" className="hairline-list mt-10">
        {[1, 2, 3].map((row) => (
          <div key={row} className="flex flex-col gap-2 py-4">
            <PlaceholderBar width={row === 2 ? "w-2/5" : "w-1/3"} />
            <PlaceholderBar width={row === 2 ? "w-4/5" : "w-2/3"} />
          </div>
        ))}
      </div>
    </div>
  );
}

export interface ClientScreenProps {
  view: ClientPageView;
  demo: string | null;
  /** The section the address asks for. */
  tab?: TabId;
}

export function ClientScreen({ view, demo, tab = "overview" }: ClientScreenProps): ReactElement {
  if (view.kind === "loading") {
    return (
      <PageFrame demo={demo} tight>
        <BackToClients />
        <Loading />
      </PageFrame>
    );
  }
  if (view.kind === "no-such-client") {
    return (
      <PageFrame demo={demo} tight>
        <BackToClients />
        <h1 className="t-title mt-4">No such client</h1>
        <p className="t-lead mt-4 text-ink-2">There is no client at this address.</p>
      </PageFrame>
    );
  }
  if (view.kind === "no-snapshot") {
    return (
      <PageFrame demo={demo} tight>
        <BackToClients />
        <h1 className="t-title mt-4">{view.client.name}</h1>
        <p className="t-small t-mono mt-3 text-ink-2">{view.client.domain}</p>
        <div className="mt-7 flex flex-col gap-4">
          <Banner tone="notice" title="No snapshot for today yet">
            <p>The daily run has not reached this client.</p>
          </Banner>
          <SeededLine />
        </div>
      </PageFrame>
    );
  }

  const { page, admin, writes } = view;
  const { snapshot } = page;
  const facts: Fact[] = [
    { label: "Snapshot", value: `${formatDay(snapshot.day)} (UTC)` },
    { label: "Prompt version", value: promptNumber(snapshot.prompt_version) },
    { label: "Model output", value: modelOutputFact(view) },
  ];

  return (
    <PageFrame
      strip={view.fallbackDay ? <FallbackStrip day={view.fallbackDay} /> : null}
      demo={demo}
      tight
    >
      <BackToClients />
      <h1 className="t-title mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        {page.name}
        {admin ? <span className="chip chip-admin tracking-normal">Admin</span> : null}
      </h1>
      <p className="t-small t-mono mt-3 text-ink-2">{snapshot.domain}</p>
      {view.shownInsteadOfToday ? (
        <div className="mt-5">
          <Banner tone="notice" title="No snapshot for today yet">
            <p>
              The daily run has not reached this client. Showing the latest one, from{" "}
              {formatDay(snapshot.day)}.
            </p>
          </Banner>
        </div>
      ) : null}
      {/* Keyed by the snapshot, so a new day's page starts from what the server sent. */}
      <ClientTabs
        key={`${page.id}-${snapshot.day}-${snapshot.finished_at}`}
        page={page}
        writes={writes}
        admin={admin}
        initialTab={tab}
      />
      <div className="mt-14 flex flex-col gap-3 border-t border-line pt-5">
        {page.seeded ? <SeededLine /> : null}
        <Facts facts={facts} />
        <p>
          {/* The report is always the live one: a demo state's flag is not carried over. */}
          <Link
            href={`/clients/${page.id}/report`}
            className="btn btn-secondary w-full wide:w-auto"
          >
            Open report
          </Link>
        </p>
      </div>
    </PageFrame>
  );
}
