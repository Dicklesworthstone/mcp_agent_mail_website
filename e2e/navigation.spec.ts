import { test, expect, ROUTES, CHAPTERS, CHAPTER_ROUTES } from "./fixtures";

test.describe("Primary user journeys", () => {
  test("home page hero is visible with its install line", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.goto("/");
    const hero = page.locator("header#top");
    await expect(hero).toBeVisible();
    await expect(hero.getByRole("heading", { level: 1 })).toContainText(/coding agents/i);
    await expect(hero.locator(".install code")).toContainText("install.sh");
    diagnostics.breadcrumb("Hero section visible");
  });

  test("hero calls to action lead into the tour", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.goto("/");
    const install = page.getByRole("link", { name: /Install in one line/i });
    await expect(install).toBeVisible();
    await install.click();
    await expect(page).toHaveURL(/#start$/);
    await expect(page.locator("section.chapter#start")).toBeInViewport();
    diagnostics.breadcrumb("Install CTA scrolled to the Start chapter");
  });

  test("the home page holds every chapter, in order", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.goto("/");
    const ids = await page.locator("main section.chapter").evaluateAll((nodes) => nodes.map((n) => n.id));
    expect(ids).toEqual([...CHAPTERS]);
    diagnostics.breadcrumb(`Chapters: ${ids.join(", ")}`);
  });

  test("a chapter page opens the tour at its chapter", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/atc");
    await page.goto("/atc");
    await expect(page.locator("main#main-content")).toHaveAttribute("data-start", "atc");
    await expect(page.locator("section.chapter#atc")).toBeInViewport({ timeout: 10_000 });
    diagnostics.breadcrumb("ATC chapter page scrolled to its chapter");
  });

  test("desktop header links each chapter and the docs", async ({ page, diagnostics }, testInfo) => {
    test.skip(testInfo.project.name === "mobile-chrome", "The desktop header shows the chapter links");
    diagnostics.setRoute("/glossary");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/glossary");
    const header = page.locator("header.top");
    for (const id of CHAPTERS) {
      await expect(header.locator(`nav.chapters a[data-chapter="${id}"]`)).toHaveAttribute("href", `/#${id}`);
    }
    await header.getByRole("link", { name: "Docs" }).click();
    await page.waitForURL("**/spec-explorer");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.locator('header.top nav.chapters a[data-chapter="leases"]').click();
    await page.waitForURL(/\/#leases$/);
    await expect(page.locator("section.chapter#leases")).toBeInViewport({ timeout: 10_000 });
    diagnostics.breadcrumb("Header took the reader to the docs and back into a chapter");
  });

  test("phone menu lists the chapters and pages, and closes when a link is followed", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const menu = page.locator("details.menu");
    await menu.locator("summary").click();
    await expect(menu).toHaveAttribute("open", "");
    const nav = menu.getByRole("navigation", { name: "Menu" });
    for (const id of CHAPTERS) {
      await expect(nav.locator(`a[href$="#${id}"]`)).toBeVisible();
    }
    await nav.getByRole("link", { name: "Glossary" }).click();
    await page.waitForURL("**/glossary");
    await expect(page.locator("details.menu")).not.toHaveAttribute("open", "");
    diagnostics.breadcrumb("Phone menu navigated to the glossary and closed");
  });

  test("phone menu closes on Escape, on a tap outside it, and when the window widens", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/glossary");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/glossary");
    const menu = page.locator("details.menu");
    const summary = menu.locator("summary");

    await summary.click();
    await expect(menu).toHaveAttribute("open", "");
    await page.keyboard.press("Escape");
    await expect(menu).not.toHaveAttribute("open", "");
    await expect(summary).toBeFocused();

    await summary.click();
    await expect(menu).toHaveAttribute("open", "");
    // The empty middle of the header bar: outside the menu, and not a link.
    await page.mouse.click(250, 28);
    await expect(menu).not.toHaveAttribute("open", "");

    await summary.click();
    await expect(menu).toHaveAttribute("open", "");
    await page.setViewportSize({ width: 1280, height: 844 });
    await expect(menu).not.toHaveAttribute("open", "");
    diagnostics.breadcrumb("Phone menu closed by Escape, an outside tap and a wider window");
  });

  test("a reloaded chapter page keeps the reader's place instead of jumping back to the chapter", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/atc");
    await page.goto("/atc");
    await expect(page.locator("section.chapter#atc")).toBeInViewport({ timeout: 10_000 });
    // Read on into the next chapter, then reload: the browser restores the place, and the page
    // must not throw it away by scrolling back to ATC's opener.
    await page.locator("section.chapter#console").scrollIntoViewIfNeeded();
    await expect(page.locator("section.chapter#console")).toBeInViewport();
    await page.reload();
    // The shell sets __amShell in the same effect, just before it decides whether to scroll, so
    // once the flag is up the decision has been made.
    await page.waitForFunction(() => (window as Window & { __amShell?: boolean }).__amShell === true);
    await expect(page.locator("section.chapter#console")).toBeInViewport();
    diagnostics.breadcrumb("Reload restored the place past the chapter");
  });

  test("footer links the site's pages and the companion app's", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/getting-started");
    await page.goto("/getting-started");
    const footer = page.locator("footer.end");
    for (const href of ["/getting-started", "/spec-explorer", "/glossary", "/support", "/privacy"]) {
      await expect(footer.locator(`a[href="${href}"]`).first()).toBeAttached();
    }
    await expect(footer).toContainText(/MIT \+ OpenAI\/Anthropic Rider/);
    await footer.locator('a[href="/glossary"]').first().click();
    await page.waitForURL("**/glossary");
    diagnostics.breadcrumb("Footer navigation works");
  });

  test("getting-started page has the install command", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/getting-started");
    await page.goto("/getting-started");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("main")).toContainText("install.sh");
    await expect(page.locator("main")).not.toContainText(/cargo install/i);
    diagnostics.breadcrumb("Install command visible");
  });

  test("glossary search and chapter filter narrow the terms and keep the address", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/glossary");
    await page.goto("/glossary");
    const entries = page.locator("#glossary-terms [data-glossary-entry]");
    const total = await entries.count();
    expect(total).toBeGreaterThan(40);
    const count = page.locator("[data-glossary-count]");
    await expect(count).toHaveAttribute("data-glossary-count", String(total));

    const search = page.getByRole("searchbox", { name: "Search the glossary" });
    await search.fill("cursor");
    await expect(page).toHaveURL(/[?&]q=cursor/);
    const shown = Number(await count.getAttribute("data-glossary-count"));
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(total);
    await expect(page.locator("#inbox-event-cursor")).toBeVisible();
    await expect(page.locator("#glossary-terms [data-glossary-entry]:visible")).toHaveCount(shown);

    await search.fill("");
    await page.getByRole("group", { name: /one chapter/i }).getByRole("button", { name: "ATC" }).click();
    await expect(page).toHaveURL(/[?&]chapter=atc/);
    for (const chapter of await page.locator("#glossary-terms [data-glossary-entry]:visible").evaluateAll((nodes) =>
      nodes.map((n) => (n as HTMLElement).dataset.chapter),
    )) {
      expect(chapter).toBe("atc");
    }

    await search.fill("zzzz-no-such-term");
    await expect(page.locator("#glossary-empty")).toBeVisible();
    diagnostics.breadcrumb("Glossary filter narrowed, kept the address, and showed the empty state");
  });

  test("glossary terms link to their chapter pages", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/glossary#shadow-mode");
    await page.goto("/glossary#shadow-mode");
    const entry = page.locator("#shadow-mode");
    await expect(entry).toBeVisible();
    await expect(entry.locator('a[href="/atc"]')).toBeVisible();
    diagnostics.breadcrumb("Shadow mode links to the ATC chapter");
  });
});

test.describe("Route crawl and link integrity", () => {
  for (const route of [...ROUTES, CHAPTER_ROUTES[0]!]) {
    test(`${route} has valid HTML structure`, async ({ page, diagnostics }) => {
      diagnostics.setRoute(route);
      await page.goto(route);

      await expect(page.locator("main")).toBeAttached();
      await expect(page.locator("h1")).toHaveCount(1);
      const headings = await page.locator("h1, h2").count();
      expect(headings).toBeGreaterThan(0);

      diagnostics.breadcrumb(`${route}: ${headings} headings found`);
    });

    test(`${route} has no broken internal links`, async ({ page, diagnostics }) => {
      diagnostics.setRoute(route);
      await page.goto(route);

      const hrefs = new Set(
        await page.locator('a[href^="/"]').evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? "")),
      );
      diagnostics.breadcrumb(`${route}: checking ${hrefs.size} internal links`);

      for (const href of hrefs) {
        const basePath = href.split("#")[0];
        if (!basePath) continue;

        const response = await page.request.get(basePath);
        expect(response.status(), `Link ${href} from ${route} returned ${response.status()}`).toBeLessThan(400);
      }
    });
  }
});
