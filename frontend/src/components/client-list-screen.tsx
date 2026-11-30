// The client list (`/clients`): how many need a fix, then the clients in three groups, each
// with one plain line and a count. The whole row is the link.

import Link from "next/link";
import type { ReactElement } from "react";
import type { ClientGroup, GroupKind } from "@/lib/view/client-groups";
import type { ClientListView } from "@/lib/view/screens";
import { FallbackStrip, PageFrame } from "./chrome";
import { Chevron, type MarkState, StateMark } from "./icons";
import { PlaceholderBar } from "./parts";

const GROUP_MARK: Record<GroupKind, MarkState> = {
  fix: "fix",
  suggestions: "note",
  clear: "ok",
  waiting: "pending",
};

function Group({ group }: { group: ClientGroup }): ReactElement {
  const id = `group-${group.kind}`;
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="t-name mb-2 flex items-center gap-2 font-semibold">
        <StateMark state={GROUP_MARK[group.kind]} size={18} />
        {group.title} <span className="font-normal text-ink-2">{group.rows.length}</span>
      </h2>
      <ul className="hairline-list">
        {group.rows.map((row) => (
          <li key={row.id} className="client-row">
            <Link href={`/clients/${row.id}`} className="row-link">
              <span className="min-w-0">
                <span className="t-name block">{row.name}</span>
                <span className="t-small mt-0.5 block text-ink-2">{row.summary}</span>
              </span>
              <span className="row-count t-small text-ink-2 wide:whitespace-nowrap">
                {row.count}
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const PLACEHOLDERS: readonly ["w-1/4" | "w-1/3" | "w-2/5", "w-3/5" | "w-2/3" | "w-4/5"][] = [
  ["w-1/3", "w-2/3"],
  ["w-2/5", "w-4/5"],
  ["w-1/4", "w-3/5"],
  ["w-2/5", "w-4/5"],
  ["w-1/3", "w-2/3"],
  ["w-2/5", "w-4/5"],
];

/** State 1: six placeholder rows where the list will be. */
function LoadingRows(): ReactElement {
  return (
    <div aria-hidden="true" className="hairline-list mt-12">
      {PLACEHOLDERS.map(([name, line], index) => (
        <div key={index} className="flex flex-col gap-2 py-4">
          <PlaceholderBar width={name} />
          <PlaceholderBar width={line} />
        </div>
      ))}
    </div>
  );
}

export interface ClientListScreenProps {
  view: ClientListView;
  demo: string | null;
}

export function ClientListScreen({ view, demo }: ClientListScreenProps): ReactElement {
  if (view.kind === "loading") {
    return (
      <PageFrame demo={demo}>
        <div aria-busy="true">
          <h1 className="t-title">Fetching today&apos;s results.</h1>
          <p className="t-lead mt-4 text-ink-2">
            Twelve clients, checked every day. This can take a few seconds.
          </p>
          <LoadingRows />
        </div>
      </PageFrame>
    );
  }
  return (
    <PageFrame
      strip={view.fallbackDay ? <FallbackStrip day={view.fallbackDay} /> : null}
      demo={demo}
    >
      <h1 className="t-title">{view.headline}</h1>
      <p className="t-lead mt-4 text-ink-2">{view.checked} Open a client to see what to do.</p>
      {view.groups.map((group) => (
        <Group key={group.kind} group={group} />
      ))}
      <p className="t-small mt-10 text-ink-2">
        These twelve companies are invented for the demo, and so are their DNS answers and figures.
        The schedule and the rules are real.
      </p>
    </PageFrame>
  );
}
