// `make browser-test`: one short journey in a real Chromium, as a visitor with no sign-in, on
// the local servers and the Firestore emulator. No model call and no key.
//
// It is started by scripts/screens.sh, which runs the backend and the frontend first. Phone
// width.

import { chromium } from "playwright-core";

const BASE = process.env.SCREENS_BASE_URL ?? "http://localhost:3000";
const CLIENT = "Northwind Cycles"; // seeded with both fixes and advisory risks

function check(condition, message) {
  if (!condition) throw new Error(message);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(30_000);

  // The first screen is "Check a domain", and the old address still leads to it.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { level: 1, name: "Can inboxes trust your email?" }).waitFor();
  await page.getByRole("textbox", { name: "Domain to check" }).waitFor();
  await page.goto(`${BASE}/check?domain=example.com`, { waitUntil: "networkidle" });
  check(
    new URL(page.url()).pathname === "/" && new URL(page.url()).search === "?domain=example.com",
    `/check went to ${page.url()}, not to / with the domain kept`,
  );
  console.log("pass  the first screen is the check, and /check redirects to it");

  await page.getByRole("link", { name: "Clients", exact: true }).click();
  // The list comes from the backend: wait for it, not for the page that holds it.
  await page.getByRole("heading", { level: 1, name: /need(s)? a fix\.$/ }).waitFor();
  const rows = page.locator(".client-row:visible");
  await rows.first().waitFor();
  check((await rows.count()) === 12, `/clients lists ${await rows.count()} clients, not 12`);
  console.log("pass  /clients lists 12 clients");

  await page.getByRole("link", { name: CLIENT }).locator("visible=true").click();
  await page.getByRole("heading", { level: 1, name: CLIENT }).waitFor();
  const fixes = await page.locator("#fixes-heading").boundingBox();
  const advisory = await page.locator("#advisory-heading").boundingBox();
  check(fixes && advisory, "the rules' heading or the suggestions' heading is not on the page");
  check(fixes.y + fixes.height <= advisory.y, "the rules' fixes are not above the suggestions");
  console.log("pass  the client page shows what the rules found above the model's suggestions");

  // A suggestion's button is inside its row: open the first one.
  await page.locator("#panel-overview .ai-list .row-toggle").first().click();
  const mark = page.getByRole("button", { name: "Mark as handled" }).first();
  await mark.waitFor();
  const markId = await mark.getAttribute("id");
  check(markId?.startsWith("mark-"), "no suggestion to mark as handled");
  // Risk ids hold ":" and ".", so they are matched as attribute values, not as #id selectors.
  const reopen = page.locator(`[id="reopen-${markId.slice("mark-".length)}"]`);
  const saved = page.waitForResponse((response) => response.url().endsWith("/handled"));
  await mark.click();
  check((await saved).ok(), "the handled click was not saved");
  await reopen.waitFor();
  console.log("pass  a suggestion is marked as handled");

  await page.reload({ waitUntil: "networkidle" });
  await reopen.waitFor();
  check(
    (await page.locator(`[id="${markId}"]`).count()) === 0,
    "the handled suggestion is back in the list",
  );
  console.log("pass  after a reload the suggestion is still hidden");
} finally {
  await browser.close();
}
