import { test, expect, ROUTES, CHAPTER_ROUTES, REDIRECTS, gotoRoute } from "./fixtures";

test.describe("Smoke tests", () => {
  test("home page loads and has correct title", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    diagnostics.breadcrumb("Navigating to home page");
    await gotoRoute(page, "/");
    diagnostics.breadcrumb("Page loaded");
    await expect(page).toHaveTitle(/Agent Mail/i);
  });

  for (const route of [...ROUTES, ...CHAPTER_ROUTES]) {
    test(`${route} returns 200 with a main content landmark`, async ({ page, diagnostics }) => {
      diagnostics.setRoute(route);
      diagnostics.breadcrumb(`Requesting ${route}`);
      const response = await page.request.get(route);
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain('id="main-content"');
    });
  }

  for (const { from, to } of REDIRECTS) {
    test(`${from} moved permanently to ${to}`, async ({ page, diagnostics }) => {
      diagnostics.setRoute(from);
      const response = await page.request.get(from, { maxRedirects: 0 });
      expect(response.status()).toBe(308);
      const location = new URL(response.headers()["location"] ?? "", "http://localhost");
      expect(`${location.pathname}${location.hash}`).toBe(to);
    });
  }

  test("an unknown path is a 404 that points back into the tour", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/no-such-page");
    const response = await page.goto("/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/No mailbox/i);
    await expect(page.locator('main a[href="/atc"]')).toBeVisible();
  });

  test("skip-to-content link exists", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await gotoRoute(page, "/");
    const skipLink = page.locator('a[href="#main-content"]');
    await expect(skipLink).toBeAttached();
    diagnostics.breadcrumb("Skip link verified");
  });

  test("spec explorer supports filtering and document open flow", async ({ page, diagnostics }) => {
    test.slow();
    diagnostics.setRoute("/spec-explorer");
    diagnostics.breadcrumb("Navigating to spec explorer");
    await gotoRoute(page, "/spec-explorer");

    const searchInput = page.locator('input[aria-label="Search spec documents"]:visible');
    await expect(searchInput).toBeVisible({ timeout: 30_000 });
    diagnostics.breadcrumb("Search input visible");

    const docButtons = page.locator("[data-spec-doc-item]:visible");
    const initialCount = await docButtons.count();
    diagnostics.breadcrumb(`Initial visible docs: ${initialCount}`);

    await searchInput.fill("cookbook");
    diagnostics.breadcrumb("Filter query applied: cookbook");

    const firstDocButton = docButtons.first();
    await expect(firstDocButton).toBeVisible();
    await expect(firstDocButton).toHaveAttribute("data-spec-doc-item", "operator-cookbook");
    expect(await docButtons.count()).toBeLessThan(initialCount);
    diagnostics.breadcrumb("Opening the operator cookbook from the list");
    await firstDocButton.click();

    await expect(page).toHaveURL(/doc=operator-cookbook/);
    await expect(page.getByRole("heading", { level: 1, name: "Operator Cookbook" })).toBeVisible();
    await expect(page.locator('[data-spec-doc-body="true"]')).toHaveCount(1);
    await expect(page.locator('[data-spec-doc-body="true"]:visible')).toContainText("am doctor");
    diagnostics.breadcrumb("Document content rendered");
  });

  test("spec explorer restores deep links and preserves cross-document navigation history", async ({ page, diagnostics }) => {
    test.slow();
    diagnostics.setRoute("/spec-explorer");
    const section = "archive-only-coordination-recovery-gh-404";
    const deepLink = `/spec-explorer?doc=recovery-runbook&category=Operations#${section}`;
    diagnostics.breadcrumb(`Navigating to deep link ${deepLink}`);
    await gotoRoute(page, deepLink);

    const docBody = page.locator('[data-spec-doc-body="true"]:visible').first();
    await expect(docBody).toBeVisible({ timeout: 30_000 });
    await expect(page).toHaveURL(/doc=recovery-runbook/);
    await expect(page).toHaveURL(/category=Operations/);
    await expect(page).toHaveURL(new RegExp(`#${section}$`));
    await expect(docBody).toHaveAttribute("data-spec-current-section", section);
    await expect(page.locator('[data-spec-doc-body="true"]')).toHaveCount(1);
    await expect(page.locator('[data-spec-reader-progress="true"]:visible').first()).toBeVisible();
    diagnostics.breadcrumb("Deep-linked doc and section restored");

    const viewportWidth = page.viewportSize()?.width ?? 0;
    if (viewportWidth >= 1024) {
      await expect(page.locator('[data-spec-progress-bar="true"]:visible').first()).toBeVisible();
      await expect(page.locator('[data-spec-rail-active="true"]:visible')).toHaveCount(1);
      diagnostics.breadcrumb("Desktop rail progress and active state visible");
    }

    // The copies' links to other registered documents open them in the reader.
    const crossLink = page.locator('[data-spec-inline-doc-link="operator-cookbook"]:visible').first();
    await crossLink.scrollIntoViewIfNeeded();
    await expect(crossLink).toBeVisible();
    await crossLink.click();

    await expect(page).toHaveURL(/doc=operator-cookbook/);
    await expect(page).toHaveURL(/#recover-from-an-archive-with-incomplete-mailbox-state-stateful/);
    await expect(page.getByRole("heading", { level: 1, name: "Operator Cookbook" })).toBeVisible();
    diagnostics.breadcrumb("Followed a cross-document link inside the reader");

    await page.goBack();

    await expect(page).toHaveURL(/doc=recovery-runbook/);
    await expect(page).toHaveURL(new RegExp(`#${section}$`));
    await expect(page.locator('[data-spec-doc-body="true"]:visible').first()).toHaveAttribute(
      "data-spec-current-section",
      section,
    );
    diagnostics.breadcrumb("Back navigation restored original deep-linked state");
  });

  test("no console errors on home page", async ({ page, diagnostics }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    diagnostics.setRoute("/");
    await gotoRoute(page, "/");
    await expect(page.getByRole("heading", { level: 1, name: /Mail for your coding agents/i })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.locator("section.chapter#coordination")).toBeAttached({ timeout: 30_000 });
    await page.waitForTimeout(1000);
    const allowlistedNoise = [/Failed to load resource: net::ERR_FILE_NOT_FOUND/i];
    const realErrors = errors.filter((e) => !allowlistedNoise.some((pattern) => pattern.test(e)));
    expect(realErrors).toEqual([]);
  });
});
