// The three sections of a client's page. `?tab=<id>` in the address opens one.

export type TabId = "overview" | "records" | "reputation";

export const TABS: readonly { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "records", label: "Records" },
  { id: "reputation", label: "Reputation" },
];

/** The section an address asks for: Overview unless it names one of the others. */
export function tabOf(name: string | undefined): TabId {
  return TABS.find((tab) => tab.id === name)?.id ?? "overview";
}
