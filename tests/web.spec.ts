import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function setup(p: Page) {
  await p.route("https://api.producthunt.com/widgets/embed-image/**", (r) =>
    r.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="60"/>',
    }),
  );
  await p.route("**/api/repo?repo=saifmodan2006%2Fpullcrumbs*", (r) =>
    r.fulfill({ json: { stargazers_count: 0 } }),
  );
  const profile = {
    login: "dev",
    name: "Tester",
    avatar_url: "https://avatars.githubusercontent.com/u/123",
    html_url: "https://github.com/dev",
  };
  const item = {
    id: "a",
    n: 5,
    repo: "org/repo",
    url: "https://github.com/org/repo/pull/5",
    kind: "pull",
    title: "Fix mobile search",
    author: "dev",
    state: "Open",
    draft: false,
    created: "2020-01-01",
    updated: "2020-01-02",
    comments: 0,
    assigned: [],
    labels: [],
  };
  await p.route("https://avatars.githubusercontent.com/**", (r) =>
    r.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
    }),
  );
  await p.route("**/api/profile?*", (r) => r.fulfill({ json: profile }));
  await p.route("**/api/search?*", (r) => {
    const more = new URL(r.request().url()).searchParams.get("cursor") === "2";
    return r.fulfill({
      json: {
        items: more
          ? [
              {
                ...item,
                id: "b",
                url: "https://github.com/dev/work/pull/6",
                n: 6,
                repo: "dev/work",
                state: "Closed",
                title: "Closed work",
              },
              {
                ...item,
                id: "c",
                url: "https://github.com/org/repo/pull/7",
                n: 7,
                state: "Merged",
                merged: "2020-02-01",
                title: "Merged work",
              },
            ]
          : [item],
        next: more ? undefined : "2",
        total: 3,
        source: "test",
        at: new Date().toISOString(),
      },
    });
  });
  await p.route("**/api/detail?*", (r) =>
    r.fulfill({
      json: {
        item,
        body: "Tested",
        checks: [{ name: "CI", state: "failure", url: item.url + "/checks" }],
        events: [],
        requested: [],
        warnings: [],
      },
    }),
  );
}
async function waitForWorkspaceSave(page: Page) {
  await expect(page.locator("p.local")).toHaveAttribute("aria-busy", "false");
}
test.beforeEach(async ({ page }) => setup(page));
test("Product Hunt badge links to the launch in both menus", async ({ page }) => {
  await page.goto("/");
  const badge = page.getByRole("link", { name: "PullCrumbs on Product Hunt" });
  await expect(badge).toHaveAttribute(
    "href",
    "https://www.producthunt.com/products/pullcrumbs?launch=pullcrumbs",
  );
  await expect(badge.locator("img")).toHaveAttribute("src", /post_id=1381598&theme=light/);
  await page.locator("#theme").click();
  await expect(badge.locator("img")).toHaveAttribute("src", /theme=dark/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Navigation" }).click();
  await expect(badge).toBeVisible();
});
test("GitHub star count updates in desktop and mobile navigation", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  const link = page.getByRole("link", { name: /Star on GitHub/ });
  await expect(link).toHaveAttribute("href", "https://github.com/saifmodan2006/pullcrumbs");
  await expect(link.locator(".starCount")).toHaveText("0");
  await page.route("**/api/repo?*", (r) =>
    r.fulfill({ json: { stargazers_count: 42 } }),
  );
  await page.clock.fastForward(180_000);
  await expect(link.locator(".starCount")).toHaveText("42");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Navigation" }).click();
  await expect(link.locator(".starCount")).toHaveText("42");
});
test("search, coverage, filter, inspect and private notes", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.locator(".row").first().waitFor();
  await p.keyboard.press("/");
  await expect(
    p.getByRole("textbox", { name: "GitHub username or URL" }),
  ).toBeFocused();
  await p.keyboard.type("@dev");
  await p.keyboard.press("Enter");
  await expect(p).toHaveURL(/u\/dev/);
  await p.getByText("Load older PRs").first().click();
  await expect(p.getByText("3 of 3", { exact: false }).first()).toBeVisible();
  await p.getByLabel("Owner", { exact: true }).selectOption("External");
  await expect(p.getByText("Closed work")).toHaveCount(0);
  await p.getByLabel("State", { exact: true }).selectOption("Merged");
  await expect(p.getByText("Merged work")).toBeVisible();
  await p.getByLabel("Owner", { exact: true }).selectOption("Any owner");
  await p.getByLabel("State", { exact: true }).selectOption("Closed");
  await expect(p.getByText("Closed work")).toBeVisible();
  await p.getByRole("link", { name: "Open workspace" }).click();
  await p.getByRole("link", { name: "Recovery", exact: true }).click();
  await p.getByRole("button", { name: /Fix mobile search/ }).click();
  await expect(p.getByRole("dialog").getByText("CI failed")).toBeVisible();
  await p.getByLabel("Private note").fill("private draft");
  await p.getByLabel("Collection", { exact: true }).fill("Personal");
  await p.keyboard.press("Escape");
  await waitForWorkspaceSave(p);
  await p.reload();
  await expect(p.getByText(/private draft/)).toBeVisible();
  await expect(p.getByText(/CI failed/)).toHaveCount(1);
  await expect(p.locator(".row")).toHaveCount(1);
  const audit = p.locator("details").filter({ hasText: "Recovery history" });
  await audit.locator("summary").click();
  await expect(audit.getByText(/CI failed/)).toHaveCount(1);
  await expect(p.locator(".row").getByText(/CI failed/)).toHaveCount(1);
  await audit.locator("summary").click();
  await p.getByLabel("Filter activity").fill("private draft");
  expect(p.url()).not.toContain("private");
  await p.getByRole("button", { name: "Save filter" }).click();
  await p.getByRole("link", { name: "Public profile" }).click();
  await expect(p.getByText("Fix mobile search")).toBeVisible();
  await expect(p.getByText(/private draft/)).toHaveCount(0);
});
test("mobile, theme, keyboard and network failure", async ({ page: p }) => {
  await p.setViewportSize({ width: 360, height: 800 });
  await p.goto("/");
  await p.getByRole("button", { name: "Use dark theme" }).click();
  await expect(p.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await p.evaluate(() => document.body.scrollWidth)).toBe(360);
  await p.keyboard.press("Control+k");
  await expect(p.getByRole("dialog")).toBeVisible();
  await p.keyboard.press("Escape");
  await p.route("**/api/search?*", (r) =>
    r.fulfill({ status: 429, json: { error: "GitHub limited this request" } }),
  );
  await p.goto("/u/dev");
  await expect(p.getByText(/GitHub limited/)).toBeVisible();
});
test("accessibility scan on search and personal workspace", async ({
  page: p,
}) => {
  for (const path of ["/", "/w/dev/Today"]) {
    await p.goto(path);
    await p.locator(".row").first().waitFor();
    const result = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    ).toEqual([]);
  }
});
test("report export, repositories and snooze", async ({ page: p }) => {
  await p.goto("/w/dev/Repositories");
  await p.locator("summary").first().click();
  await p.getByRole("button", { name: /Fix mobile search/ }).click();
  await p
    .getByRole("dialog")
    .getByLabel("Snooze until", { exact: true })
    .fill("2099-01-01");
  await p.keyboard.press("Escape");
  await p.getByRole("link", { name: "Today", exact: true }).click();
  await expect(p.getByText(/No matches/)).toBeVisible();
  await p.getByRole("link", { name: "Reports" }).click();
  const download = p.waitForEvent("download");
  await p.getByText("CSV", { exact: true }).click();
  expect((await download).suggestedFilename()).toBe("pullcrumbs.csv");
});
for (const [name, path, width, height] of [
  ["search", "/", 1440, 960],
  ["compact", "/", 390, 844],
  ["today", "/w/dev/Today", 1280, 900],
  ["dark", "/", 1024, 768],
] as const) {
  test("visual baseline " + name, async ({ page }, info) => {
    test.skip(
      info.project.name !== "chromium" || process.platform !== "win32",
      "Reference images use Windows Chromium font rendering",
    );
    await page.setViewportSize({ width, height });
    await page.emulateMedia({
      colorScheme: name === "dark" ? "dark" : "light",
      reducedMotion: "reduce",
    });
    await page.goto(path);
    await page.locator(".row").first().waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await expect(page).toHaveScreenshot(name + ".png", {
      animations: "disabled",
      mask: [page.locator(".coverage,.row button>small")],
      maxDiffPixelRatio: 0.001,
    });
  });
}
test("recovery audit, dismissal, restoration and named filters", async ({
  page: p,
}) => {
  await p.goto("/w/dev/Recovery");
  await p.getByRole("button", { name: /Fix mobile search/ }).click();
  await p.getByRole("button", { name: "Dismiss recommendation" }).click();
  await p.keyboard.press("Escape");
  await expect(p.locator(".row")).toHaveCount(0);
  await p.locator("summary").filter({ hasText: "Recovery history" }).click();
  await expect(p.getByText(/· Dismissed/)).toBeVisible();
  await p.goto("/w/dev/Collections");
  await p.getByRole("button", { name: /Fix mobile search/ }).click();
  await p.getByRole("button", { name: "Resume work" }).click();
  await p.keyboard.press("Escape");
  await waitForWorkspaceSave(p);
  await p.goto("/w/dev/Recovery");
  await expect(p.locator(".row")).toHaveCount(1);
  await p.getByLabel("Filter activity").fill("mobile");
  await p.getByLabel("Filter name").fill("My filter");
  await p.getByRole("button", { name: "Save filter" }).click();
  await waitForWorkspaceSave(p);
  await p.reload();
  await p.getByRole("button", { name: "My filter", exact: true }).click();
  await expect(p.getByLabel("Filter activity")).toHaveValue("mobile");
});
test("program directory and local research persist", async ({ page: p }) => {
  await p.route("**/api/programs?*", (r) =>
    r.fulfill({
      json: {
        orgs: [
          { name: "Test project", slug: "test", technologies: ["TypeScript"] },
        ],
      },
    }),
  );
  await p.goto("/w/dev/GSoC");
  await p.getByText(/participating organizations/).click();
  await p.getByLabel("Find a program or technology").fill("typescript");
  await expect(p.getByText(/Test project/)).toBeVisible();
  await p.getByRole("button", { name: "Bookmark", exact: true }).click();
  await p.getByLabel("GitHub organization").fill("team");
  await p.getByLabel("Project ideas").fill("Research");
  await waitForWorkspaceSave(p);
  await p.reload();
  await p.getByLabel("GitHub organization").fill("team");
  await expect(p.getByLabel("Project ideas")).toHaveValue("Research");
});
test("large account keeps the initial DOM bounded and supports further pages", async ({
  page: p,
}) => {
  await p.route("**/api/search?*", (r) =>
    r.fulfill({
      json: {
        at: new Date().toISOString(),
        total: 2000,
        source: "fixture",
        items: Array.from({ length: 2000 }, (_, n) => ({
          id: String(n),
          n,
          repo: "team/project",
          kind: "pull",
          url: "https://github.com/team/project/pull/" + n,
          title: "Item " + n,
          author: "dev",
          created: "2025-01-01",
          updated: "2025-01-01",
          state: "Open",
          labels: [],
          assigned: [],
          comments: 0,
        })),
      },
    }),
  );
  await p.goto("/u/dev/Pulls");
  await expect(p.locator(".row")).toHaveCount(100);
  await p.getByText(/Show more/).click();
  await expect(p.locator(".row")).toHaveCount(200);
  await p.getByLabel("Filter activity").fill("Item 1999");
  await expect(p.locator(".row")).toHaveCount(1);
});
