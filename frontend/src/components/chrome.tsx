// The shared chrome: header, admin bar, saved-copy notice, footer and the frame every page sits in.

import Link from "next/link";
import { type ReactElement, type ReactNode, Suspense } from "react";
import { FALLBACK } from "@/lib/fallback";
import { backendReachable, currentActor } from "@/lib/server/data";
import { repositoryUrl } from "@/lib/server/env";
import { demoNotice } from "@/lib/view/demo";
import { FALLBACK_TITLE, fallbackNotice } from "@/lib/view/screens";
import { LogoMark, StateMark } from "./icons";
import { Banner } from "./parts";
import { RetryButton } from "./retry-button";
import { CurrentNav, NavLinks } from "./site-nav";
import { SignOutButton } from "./sign-out-button";
import { ThemeSwitch } from "./theme-switch";

/** The reading column: 680 wide at most, centred, 32 from the window's edge (16 on a phone). */
export const CONTAINER = "mx-auto w-full max-w-content px-4 wide:px-8";
/** The header is wider than the column under it: 1120. */
const HEADER = "mx-auto w-full max-w-header px-4 wide:px-8";

export function SiteHeader(): ReactElement {
  return (
    <header className="no-print">
      <div className={`${HEADER} flex flex-wrap items-center gap-x-5 py-1 wide:py-3`}>
        <Link href="/" className="wordmark order-1">
          <LogoMark />
          Domain Health
        </Link>
        <nav aria-label="Main" className="order-3 w-full wide:order-2 wide:ml-auto wide:w-auto">
          {/* The address is not known until the request: until then no link is current. */}
          <Suspense fallback={<NavLinks path={null} />}>
            <CurrentNav />
          </Suspense>
        </nav>
        <div className="order-2 ml-auto wide:order-3 wide:ml-0">
          <ThemeSwitch />
        </div>
      </div>
    </header>
  );
}

/** Shown only to the signed-in admin, directly under the header. */
export async function AdminBar(): Promise<ReactElement | null> {
  const actor = await currentActor();
  if (!actor.admin) {
    return null;
  }
  return (
    <div className="strip no-print">
      <div className={`${HEADER} t-small flex flex-wrap items-center gap-x-4 py-1`}>
        <p className="flex items-start gap-3 py-2">
          <StateMark state="confirm" label="Note" />
          <span>
            Signed in as admin. Handled and reopen change the shared list, not a visitor&apos;s own.
          </span>
        </p>
        <SignOutButton />
      </div>
    </div>
  );
}

/** State 15: the bundled snapshots are showing, and writes and the live check are off. */
export function FallbackStrip({ day }: { day: string }): ReactElement {
  return (
    <div className="no-print mb-9">
      <Banner tone="notice" role="status" title={FALLBACK_TITLE} action={<RetryButton />}>
        <p>{fallbackNotice(day)}</p>
      </Banner>
    </div>
  );
}

async function StripIfAway(): Promise<ReactElement | null> {
  return (await backendReachable()) ? null : <FallbackStrip day={FALLBACK.generated_for_day} />;
}

/** For pages that load nothing else from the backend: asks whether it is there, and says if not. */
export function ServiceStrip(): ReactElement {
  return (
    <Suspense fallback={null}>
      <StripIfAway />
    </Suspense>
  );
}

function SiteFooter({ demo }: { demo: string | null }): ReactElement {
  const source = repositoryUrl();
  return (
    <footer className="no-print">
      <div className={CONTAINER}>
        <div className="t-small flex flex-col gap-2 border-t border-line pt-4 pb-6 text-ink-2">
          {demo ? (
            <p className="rounded-sheet bg-notice-wash px-3 py-2 text-ink">
              {demoNotice(demo)} Remove <code className="t-mono whitespace-nowrap">?demo</code> from
              the address for live data.
            </p>
          ) : null}
          <p>A public rebuild on seeded data. The twelve clients are invented.</p>
          <ul className="flex flex-wrap gap-x-6">
            <li>
              <Link href="/about" className="link tap">
                About this demo
              </Link>
            </li>
            {source ? (
              <li>
                <a href={source} className="link tap">
                  Source
                </a>
              </li>
            ) : null}
            <li>
              <Link href="/admin" className="link tap">
                Admin sign-in
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

export interface PageFrameProps {
  /** A notice at the top of the page: the saved-copy notice. */
  strip?: ReactNode;
  /** The demo state being drawn, named in the footer. */
  demo?: string | null;
  /** A page that opens with the way back sits closer to the header. */
  tight?: boolean;
  children: ReactNode;
}

export function PageFrame({ strip, demo, tight, children }: PageFrameProps): ReactElement {
  return (
    <>
      <main
        id="content"
        tabIndex={-1}
        className={`${CONTAINER} flex-1 pb-20 outline-none ${tight ? "pt-5 wide:pt-7" : "pt-10 wide:pt-16"}`}
      >
        {strip}
        {children}
      </main>
      <SiteFooter demo={demo ?? null} />
    </>
  );
}
