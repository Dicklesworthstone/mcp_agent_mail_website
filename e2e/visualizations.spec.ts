import type { Locator, Page, TestInfo } from "@playwright/test";

import { test, expect, gotoRoute, CHAPTERS, revealTerminal } from "./fixtures";

function collectUnexpectedErrors(page: Page) {
  const errors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push(msg.text());
    }
  });

  page.on("pageerror", (error) => {
    errors.push(error.message);
  });

  return errors;
}

function expectNoUnexpectedErrors(errors: string[]) {
  const allowlistedNoise = [/Failed to load resource: net::ERR_FILE_NOT_FOUND/i];
  const realErrors = errors.filter(
    (error) => !allowlistedNoise.some((pattern) => pattern.test(error))
  );

  expect(realErrors).toEqual([]);
}

async function expectNoHorizontalOverflow(page: Page) {
  const widths = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));

  expect(widths.scrollWidth).toBeLessThanOrEqual(widths.innerWidth + 1);

  return widths;
}

async function attachLocatorScreenshot(testInfo: TestInfo, name: string, locator: Locator) {
  await testInfo.attach(name, {
    body: await locator.screenshot(),
    contentType: "image/png",
  });
}

async function gotoAndWaitForMain(page: Page, route: string) {
  await gotoRoute(page, route);
  const main = page.locator("main#main-content");
  await expect(main).toBeVisible();
  return main;
}

/** Scrolls through the page so every figure has come into view once (they reveal on scroll). */
async function scrollThrough(page: Page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 600) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(40);
  }
}

test.describe("Home chapters and their figures", () => {
  test("every chapter opens with its number, name and headline", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await gotoAndWaitForMain(page, "/");

    for (const [index, id] of CHAPTERS.entries()) {
      const chapter = page.locator(`section.chapter#${id}`);
      await expect(chapter).toBeAttached();
      await expect(chapter.locator(".opener .kick .num")).toHaveText(String(index + 1).padStart(2, "0"));
      await expect(chapter.locator(`h2#${id}-title`)).toBeAttached();
    }
    diagnostics.breadcrumb(`${CHAPTERS.length} chapter openers present`);
  });

  test("figures render framed, titled and inside the page width", async ({ page, diagnostics }) => {
    const errors = collectUnexpectedErrors(page);
    diagnostics.setRoute("/");
    await gotoAndWaitForMain(page, "/");
    await scrollThrough(page);

    const figures = page.locator("main figure.fig");
    const count = await figures.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      await expect(figures.nth(i).locator(".fig-title")).not.toBeEmpty();
    }
    await expectNoHorizontalOverflow(page);
    expectNoUnexpectedErrors(errors);
    diagnostics.breadcrumb(`${count} figures rendered without overflow or runtime errors`);
  });

  test("the home page renders with reduced motion", async ({ page, diagnostics }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = collectUnexpectedErrors(page);

    diagnostics.setRoute("/");
    await gotoAndWaitForMain(page, "/");
    await scrollThrough(page);
    await expect(page.locator("section.chapter#start")).toBeAttached();
    // Blocks that rise into view on scroll stand still and visible instead.
    const hidden = await page.locator(".reveal").evaluateAll(
      (nodes) => nodes.filter((n) => Number(getComputedStyle(n).opacity) < 0.99).length,
    );
    expect(hidden).toBe(0);
    expectNoUnexpectedErrors(errors);

    diagnostics.breadcrumb("Reduced motion: home page renders with every block visible");
  });
});

test.describe("Mobile visualization regressions", () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Mobile-only regression coverage");
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  test("home page renders on mobile without hydration or runtime errors", async ({
    page,
    diagnostics,
  }) => {
    const errors = collectUnexpectedErrors(page);

    diagnostics.setRoute("/");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await gotoAndWaitForMain(page, "/");
    await scrollThrough(page);
    await page.waitForTimeout(1200);

    await expectNoHorizontalOverflow(page);
    expectNoUnexpectedErrors(errors);
    diagnostics.breadcrumb("Mobile home render completed without hydration/runtime console errors");
  });

  test("hero media stays inside the mobile viewport", async ({ page, diagnostics }, testInfo) => {
    diagnostics.setRoute("/");
    await gotoAndWaitForMain(page, "/");
    await revealTerminal(page);

    const hero = page.getByTestId("hero-tui-demo");
    const terminal = hero.getByRole("region", {
      name: "Interactive Agent Mail FrankenTUI dashboard",
    });
    await expect(hero.getByTestId("hero-dashboard-runtime-status")).toContainText(/dashboard screen ready/i, {
      timeout: 30_000,
    });
    await expect(terminal).toHaveAttribute("data-active-screen", "dashboard");
    await expect(hero.getByTestId("hero-agent-mail-canvas")).toBeVisible();
    await hero.scrollIntoViewIfNeeded();
    await expect(hero).toBeVisible({ timeout: 30_000 });

    const widths = await expectNoHorizontalOverflow(page);
    const heroBox = await hero.boundingBox();
    expect(heroBox?.width ?? 0).toBeLessThanOrEqual(widths.innerWidth + 1);

    await attachLocatorScreenshot(testInfo, "mobile-hero-media", hero);
    diagnostics.breadcrumb(`Hero media fits within ${widths.innerWidth}px mobile viewport`);
  });

  for (const route of ["/leases", "/glossary", "/spec-explorer"]) {
    test(`${route} stays inside the mobile viewport`, async ({ page, diagnostics }) => {
      diagnostics.setRoute(route);
      await gotoAndWaitForMain(page, route);
      await scrollThrough(page);
      await expectNoHorizontalOverflow(page);
      diagnostics.breadcrumb(`${route} has no horizontal overflow on a phone`);
    });
  }
});
