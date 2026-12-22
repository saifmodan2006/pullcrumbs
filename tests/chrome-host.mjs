import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const folder = resolve("extensions/chrome");
const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  args: [`--disable-extensions-except=${folder}`, `--load-extension=${folder}`],
});
try {
  const page = await context.newPage();
  await page.goto("chrome://extensions");
  const extension = page
    .locator("extensions-item")
    .filter({ hasText: "PullCrumbs" });
  const id = await extension.getAttribute("id", { timeout: 12000 });
  assert.ok(id);
  await page.goto(`chrome-extension://${id}/index.html`);
  await page.locator("#user").fill("dev");
  await page.getByRole("button", { name: "Check repository" }).click();
  await page
    .getByText("Use the toolbar on a GitHub repository tab.")
    .waitFor({ timeout: 6000 });
  console.log(
    "Chromium loaded the MV3 extension and rejected a non-repository tab",
  );
} finally {
  await context.close();
}
