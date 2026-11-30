import type { Metadata } from "next";
import localFont from "next/font/local";
import { type ReactElement, Suspense } from "react";
import { Announcer } from "@/components/announcer";
import { AdminBar, SiteHeader } from "@/components/chrome";
import "./globals.css";

// Geist for text and Geist Mono for records, domains and values. Both come from files in the
// repository (src/fonts, with their licence), so the build needs no network and a visitor's
// browser asks no other site for a font.
const geistSans = localFont({
  src: "../fonts/Geist-Variable.woff2",
  variable: "--font-geist-sans",
  display: "swap",
  weight: "100 900",
});

const geistMono = localFont({
  src: "../fonts/GeistMono-Variable.woff2",
  variable: "--font-geist-mono",
  display: "swap",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: { default: "domain-health", template: "%s - domain-health" },
  // Not the claim sentence: a search result or a link preview would show it without its limit.
  description:
    "A demo of a daily email-domain health check on invented clients. Its eval result and its limit are on the page.",
};

// Runs before the first paint, so a saved theme never flashes.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">): ReactElement {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <a href="#content" className="skip-link no-print">
          Skip to content
        </a>
        <SiteHeader />
        <Suspense fallback={null}>
          <AdminBar />
        </Suspense>
        {children}
        <Announcer />
      </body>
    </html>
  );
}
