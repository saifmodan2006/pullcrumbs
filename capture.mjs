import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
mkdirSync("docs", { recursive: true });
const browser = await chromium.launch();
for (const [file, path, width, height] of [
  ["home", "", 1440, 960],
  ["mobile", "", 390, 844],
  ["workspace", "w/saifmodan2006/Today", 1280, 900],
  ["profile", "u/saifmodan2006", 390, 844],
]) {
  const p = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  p.on("pageerror", (e) => console.log(e.message));
  p.on("requestfailed", (req) => console.log(req.url(), req.failure()));
  await p.goto((process.env.BASE_URL || "http://localhost:4173/") + path);
  await p.waitForSelector(".row,.notice", { timeout: 8000 }).catch(() => {});
  await p
    .locator(".identity img")
    .first()
    .evaluate((img) => img.decode(), null, { timeout: 5000 })
    .catch(() => {});
  console.log(
    file,
    await p.evaluate(() => [
      document.body.scrollWidth,
      Math.round(performance.getEntriesByType("navigation")[0].responseStart),
      Math.round(
        performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
      ),
      document.querySelector(".identity img")?.naturalWidth,
    ]),
  );
  await p.screenshot({ path: "docs/" + file + ".png" });
  if (file === "home") {
    await p.locator("#theme").click();
    await p.waitForTimeout(250);
    await p.screenshot({ path: "docs/dark.png" });
  }
  await p.close();
}
await browser.close();
