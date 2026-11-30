"use client";

// One square button in the header. The choice is remembered between visits (the layout's script
// reads it before the first paint); with nothing saved the page follows the visitor's system.
// The picture is chosen by CSS from the theme in force (`.when-light`, `.when-dark` in
// globals.css), so the server and the browser draw the same thing and a saved choice never
// flashes.

import type { ReactElement } from "react";
import { Moon, Sun } from "./icons";

type Theme = "light" | "dark";

function themeInForce(): Theme {
  const chosen = document.documentElement.getAttribute("data-theme");
  if (chosen === "light" || chosen === "dark") {
    return chosen;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function switchTheme(): void {
  const next: Theme = themeInForce() === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try {
    window.localStorage.setItem("theme", next);
  } catch {
    // No storage: the choice lasts for this page only.
  }
}

export function ThemeSwitch(): ReactElement {
  return (
    <button
      type="button"
      className="theme-switch"
      aria-label="Switch between light and dark"
      onClick={switchTheme}
    >
      <span className="when-light">
        <Moon />
      </span>
      <span className="when-dark">
        <Sun />
      </span>
    </button>
  );
}
