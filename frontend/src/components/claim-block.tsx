import Link from "next/link";
import type { ReactElement } from "react";
import { CLAIM } from "@/content/claim";
import { LIMIT } from "@/content/limit";

/**
 * The claim and its limit, always together in one ruled block: the limit directly under the
 * claim, in the same ink.
 */
export function ClaimBlock(): ReactElement {
  return (
    <section
      aria-label="What this is, and its limit"
      className="flex flex-col gap-5 border-t border-line pt-5"
    >
      <div>
        <p className="t-small text-ink-2">What this is</p>
        <p className="t-lead mt-1 text-ink">{CLAIM}</p>
      </div>
      <div>
        <p className="t-small text-ink-2">Its limit</p>
        <p className="t-body mt-1 text-ink">
          {LIMIT}{" "}
          <Link href="/evals" className="link">
            See the eval result
          </Link>
        </p>
      </div>
    </section>
  );
}
