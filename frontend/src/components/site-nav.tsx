"use client";

// The links in the header, in order: check a domain, the clients, why rules, about. The current
// page's link is marked; a client's page marks "Clients".

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";

const LINKS: readonly { href: string; label: string }[] = [
  { href: "/", label: "Check a domain" },
  { href: "/clients", label: "Clients" },
  { href: "/evals", label: "Why rules" },
  { href: "/about", label: "About" },
];

/** The link a path belongs under: a client's page and its report are under "Clients". */
export function currentLink(path: string | null): string | null {
  if (path === null) {
    return null;
  }
  if (path === "/clients" || path.startsWith("/clients/")) {
    return "/clients";
  }
  return LINKS.some((link) => link.href === path) ? path : null;
}

export interface NavLinksProps {
  /** The address being shown, or null while it is not known. */
  path: string | null;
}

export function NavLinks({ path }: NavLinksProps): ReactElement {
  const current = currentLink(path);
  return (
    <ul className="flex flex-wrap gap-x-5 wide:gap-x-6">
      {LINKS.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            className="nav-link"
            aria-current={current !== link.href ? undefined : path === link.href ? "page" : "true"}
          >
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function CurrentNav(): ReactElement {
  return <NavLinks path={usePathname()} />;
}
