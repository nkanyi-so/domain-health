import { describe, expect, it } from "vitest";
import { currentLink } from "@/components/site-nav";
import { TABS, tabOf } from "./tabs";

describe("a client's three sections", () => {
  it("are Overview, Records and Reputation, in order", () => {
    expect(TABS.map((tab) => tab.label)).toEqual(["Overview", "Records", "Reputation"]);
  });

  it("opens the one the address names, and Overview for anything else", () => {
    expect(tabOf("records")).toBe("records");
    expect(tabOf("reputation")).toBe("reputation");
    expect(tabOf(undefined)).toBe("overview");
    expect(tabOf("nonsense")).toBe("overview");
  });
});

describe("the header's links", () => {
  it("marks the page being shown, and Clients on a client's page and its report", () => {
    expect(currentLink("/")).toBe("/");
    expect(currentLink("/clients")).toBe("/clients");
    expect(currentLink("/clients/northwind-cycles")).toBe("/clients");
    expect(currentLink("/clients/northwind-cycles/report")).toBe("/clients");
    expect(currentLink("/evals")).toBe("/evals");
    expect(currentLink("/admin")).toBeNull();
    expect(currentLink(null)).toBeNull();
  });
});
