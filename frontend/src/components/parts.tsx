// Small parts used on every screen: the seeded tag, the Rule and AI suggestion tags, banners,
// the facts list and the placeholder bars.

import type { ReactElement, ReactNode } from "react";
import { StateMark } from "./icons";

export function SeededTag(): ReactElement {
  return <span className="tag-seeded">seeded</span>;
}

/** Decided by code. Always with a solid line. */
export function RuleTag(): ReactElement {
  return <span className="tag-rule">Rule</span>;
}

/** Suggested by the model. Always with a dashed line. */
export function AiTag(): ReactElement {
  return <span className="tag-ai">AI suggestion</span>;
}

/** A bar met or missed, on the eval tables: a mark with its word. */
export function MetChip({ met }: { met: boolean }): ReactElement {
  return (
    <span className="inline-flex items-center gap-2">
      <StateMark state={met ? "ok" : "fix"} size={18} label={met ? "Met" : "Missed"} />
      {met ? "met" : "missed"}
    </span>
  );
}

export type BannerTone = "notice" | "error" | "ok";

export interface BannerProps {
  tone: BannerTone;
  title: string;
  children?: ReactNode;
  /** `alert` for errors and refusals; a notice is read with the page. */
  role?: "alert" | "status";
  id?: string;
  /** A button or a link at the banner's right. */
  action?: ReactNode;
}

export function Banner({ tone, title, children, role, id, action }: BannerProps): ReactElement {
  return (
    <div
      id={id}
      role={role}
      className={`banner banner-${tone} ${action ? "banner-action" : ""}`.trim()}
    >
      <StateMark state={tone === "notice" ? "confirm" : tone === "error" ? "fix" : "ok"} />
      <div>
        <p className="banner-title">{title}</p>
        {children}
      </div>
      {action}
    </div>
  );
}

export interface Fact {
  label: string;
  value: string;
}

/** Label and value pairs in small type: one row at the wide breakpoint, stacked on a phone. */
export function Facts({ facts }: { facts: readonly Fact[] }): ReactElement {
  return (
    <dl className="t-small flex flex-col gap-1 wide:flex-row wide:flex-wrap wide:gap-x-8">
      {facts.map((fact) => (
        <div key={fact.label} className="flex gap-2">
          <dt className="shrink-0 whitespace-nowrap text-ink-2">{fact.label}</dt>
          <dd className="text-ink">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A grey bar where text will be. */
export function PlaceholderBar({
  width,
}: {
  width: "w-1/4" | "w-1/3" | "w-2/5" | "w-3/5" | "w-2/3" | "w-4/5";
}): ReactElement {
  return <div className={`placeholder-bar ${width}`} />;
}
