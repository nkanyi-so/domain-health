import type { Metadata } from "next";
import { type ReactElement, Suspense } from "react";
import { ClientListScreen } from "@/components/client-list-screen";
import { demoClientList } from "@/data/demo-states";
import { FALLBACK } from "@/lib/fallback";
import { loadClientList, loadClientPages } from "@/lib/server/data";
import { demoName } from "@/lib/view/demo";
import { clientListView } from "@/lib/view/screens";

export const metadata: Metadata = { title: "Clients" };

async function Clients({
  searchParams,
}: Pick<PageProps<"/clients">, "searchParams">): Promise<ReactElement> {
  const demo = demoName("list", (await searchParams).demo);
  if (demo) {
    return <ClientListScreen view={demoClientList(demo)} demo={demo} />;
  }
  const load = await loadClientList();
  // Each client's line is written from its own snapshot, asked for once the list is in.
  const pages = load.kind === "ok" ? await loadClientPages(load.list) : {};
  return <ClientListScreen view={clientListView(load, FALLBACK, pages)} demo={null} />;
}

export default function Page({ searchParams }: PageProps<"/clients">): ReactElement {
  // Until the snapshots arrive the page is the loading state.
  return (
    <Suspense fallback={<ClientListScreen view={{ kind: "loading" }} demo={null} />}>
      <Clients searchParams={searchParams} />
    </Suspense>
  );
}
