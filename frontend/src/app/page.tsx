import type { Metadata } from "next";
import { type ReactElement, Suspense } from "react";
import { FallbackStrip, PageFrame } from "@/components/chrome";
import { LiveCheck, type LiveCheckMode } from "@/components/live-check";
import { demoLiveCheck } from "@/data/demo-states";
import { FALLBACK } from "@/lib/fallback";
import { backendReachable } from "@/lib/server/data";
import { demoName, firstValue } from "@/lib/view/demo";
import type { LiveCheckView } from "@/lib/view/live-check";

// The first screen. The layout's "%s - domain-health" reaches the screens below this one, not
// this one itself.
export const metadata: Metadata = { title: { absolute: "Check a domain - domain-health" } };

interface ScreenProps {
  domain: string;
  mode: LiveCheckMode;
  demo: string | null;
  demoView?: LiveCheckView;
}

function Screen({ domain, mode, demo, demoView }: ScreenProps): ReactElement {
  return (
    <PageFrame
      strip={mode === "off" ? <FallbackStrip day={FALLBACK.generated_for_day} /> : null}
      demo={demo}
    >
      <h1 className="t-title">Can inboxes trust your email?</h1>
      <p className="t-lead mt-4 max-w-lead text-ink-2">
        Type a domain. We read the three records every inbox checks before it accepts a message,
        then tell you in plain words who can send as you, what is fine, and what to fix.
      </p>
      {/* Keyed, so a new address starts a new check. */}
      <LiveCheck
        key={`${mode}-${demo ?? ""}-${domain}`}
        initialDomain={domain}
        mode={mode}
        demoView={demoView}
      />
    </PageFrame>
  );
}

async function Check({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">): Promise<ReactElement> {
  const query = await searchParams;
  const domain = (firstValue(query.domain) ?? "").trim().slice(0, 300);
  const demo = demoName("check", query.demo);
  if (demo) {
    return (
      <Screen domain={domain} mode="demo" demo={demo} demoView={demoLiveCheck(demo, domain)} />
    );
  }
  // Opening the page only asks whether the backend is there. The check itself is a POST made
  // only when the visitor presses "Check".
  const reachable = await backendReachable();
  return <Screen domain={domain} mode={reachable ? "live" : "off"} demo={null} />;
}

export default function Page({ searchParams }: PageProps<"/">): ReactElement {
  return (
    <Suspense fallback={<Screen domain="" mode="live" demo={null} />}>
      <Check searchParams={searchParams} />
    </Suspense>
  );
}
