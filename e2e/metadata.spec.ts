import { test, expect, ROUTES, CHAPTERS, CHAPTER_ROUTES, gotoRoute } from "./fixtures";

// These tests read the document head, which is complete at DOMContentLoaded (gotoRoute).

const SITE = "https://mcpagentmail.com";

function parseJsonLdObject(raw: string, context: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    throw new Error("Expected a JSON object");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`${context} contains invalid JSON-LD: ${detail}`);
  }
}

async function jsonLdOf(page: import("@playwright/test").Page): Promise<Record<string, unknown>[]> {
  const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
  return scripts.map((raw, i) => parseJsonLdObject(raw, `JSON-LD script ${i}`));
}

test.describe("Metadata and SEO validation", () => {
  for (const route of [...ROUTES, ...CHAPTER_ROUTES]) {
    test(`${route} has its own canonical URL, title, description and viewport`, async ({ page, diagnostics }) => {
      diagnostics.setRoute(route);
      await gotoRoute(page, route);

      const head = await page.evaluate(() => {
        const attr = (selector: string, name: string) => document.querySelector(selector)?.getAttribute(name) ?? null;
        return {
          canonical: attr('link[rel="canonical"]', "href"),
          description: attr('meta[name="description"]', "content") ?? "",
          viewport: attr('meta[name="viewport"]', "content") ?? "",
          ogUrl: attr('meta[property="og:url"]', "content"),
        };
      });
      const canonical = head.canonical;
      expect(canonical, `${route} canonical`).toBe(route === "/" ? SITE : `${SITE}${route}`);

      const title = await page.title();
      expect(title).toMatch(/Agent Mail/);
      // The layout's template adds the site name once; a page that adds it too doubles it.
      expect(title.match(/MCP Agent Mail/g)?.length ?? 0, title).toBeLessThanOrEqual(1);

      expect(head.description.length, `${route} description`).toBeGreaterThan(20);
      expect(head.viewport).toContain("width=device-width");

      // /privacy and /support (the companion app's App Store pages) set no og:url; any page that
      // does must agree with its canonical URL.
      if (head.ogUrl !== null) expect(head.ogUrl, `${route} og:url`).toBe(canonical);

      diagnostics.breadcrumb(`${route}: "${title}" -> ${canonical}`);
    });
  }

  for (const route of [...ROUTES, ...CHAPTER_ROUTES]) {
    test(`${route} shares as a large card with a 1200×630 image`, async ({ page, diagnostics }) => {
      diagnostics.setRoute(route);
      await gotoRoute(page, route);
      const card = await page.evaluate(() => {
        const meta = (selector: string) => document.querySelector(selector)?.getAttribute("content") ?? null;
        return {
          twitterCard: meta('meta[name="twitter:card"]'),
          image: meta('meta[property="og:image"]'),
          width: meta('meta[property="og:image:width"]'),
          height: meta('meta[property="og:image:height"]'),
        };
      });
      // A page's own `twitter` metadata replaces the layout's, card type included.
      expect(card.twitterCard, `${route} twitter:card`).toBe("summary_large_image");
      expect(card.image, `${route} og:image`).toBeTruthy();
      expect(card.width, `${route} og:image:width`).toBe("1200");
      expect(card.height, `${route} og:image:height`).toBe("630");

      // The image URL is absolute on the production host; fetch the same path from this server.
      const image = await page.request.get(new URL(card.image!).pathname);
      expect(image.status(), `${route} ${card.image}`).toBe(200);
      expect(image.headers()["content-type"], `${route} ${card.image}`).toMatch(/^image\//);
      diagnostics.breadcrumb(`${route}: ${card.image}`);
    });
  }

  test("every page has a different title", async ({ page }) => {
    const titles = new Map<string, string>();
    for (const route of [...ROUTES, ...CHAPTER_ROUTES]) {
      await gotoRoute(page, route);
      const title = await page.title();
      expect(titles.get(title), `${route} repeats the title of ${titles.get(title)}`).toBeUndefined();
      titles.set(title, route);
    }
  });

  test("home page JSON-LD names the release and the signed installer", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await gotoRoute(page, "/");

    const blocks = await jsonLdOf(page);
    expect(blocks.length).toBeGreaterThanOrEqual(2);
    for (const block of blocks) expect(block["@context"]).toBe("https://schema.org");

    const app = blocks.find((b) => b["@type"] === "SoftwareApplication");
    expect(app, "SoftwareApplication JSON-LD").toBeDefined();
    expect(String(app!.softwareVersion)).toMatch(/^\d+\.\d+\.\d+$/);
    expect(String(app!.license)).toMatch(/\/LICENSE$/);
    expect(blocks.find((b) => b["@type"] === "WebSite")).toBeDefined();
    diagnostics.breadcrumb(`SoftwareApplication v${app!.softwareVersion}`);
  });

  test("getting-started page has FAQ and HowTo structured data", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/getting-started");
    await gotoRoute(page, "/getting-started");

    const blocks = await jsonLdOf(page);
    expect(blocks.some((b) => b["@type"] === "FAQPage"), "FAQPage JSON-LD").toBe(true);
    const howTo = blocks.find((b) => b["@type"] === "HowTo");
    expect(howTo, "HowTo JSON-LD").toBeDefined();
    expect(JSON.stringify(howTo)).toContain("install.sh");
    expect(JSON.stringify(howTo)).not.toMatch(/cargo install/i);
    diagnostics.breadcrumb("FAQ and HowTo structured data verified");
  });

  test("glossary page describes its terms as a DefinedTermSet", async ({ page }) => {
    await gotoRoute(page, "/glossary");
    const set = (await jsonLdOf(page)).find((b) => b["@type"] === "DefinedTermSet");
    expect(set, "DefinedTermSet JSON-LD").toBeDefined();
    const terms = set!.hasDefinedTerm as Array<Record<string, unknown>>;
    expect(terms.length).toBe(await page.locator("#glossary-terms [data-glossary-entry]").count());
    for (const term of terms) expect(String(term.url)).toMatch(new RegExp(`^${SITE}/glossary#[a-z0-9-]+$`));
  });

  test("the site icon is served", async ({ page }) => {
    await gotoRoute(page, "/");
    const href = await page.locator('link[rel="icon"]').first().getAttribute("href");
    expect(href).toBeTruthy();
    const response = await page.request.get(href!);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^image\//);
  });

  test("robots.txt is accessible and points at the sitemap", async ({ page, diagnostics }) => {
    const response = await page.request.get("/robots.txt");
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).toContain("User-Agent");
    expect(body).toContain(`${SITE}/sitemap.xml`);
    diagnostics.breadcrumb("robots.txt validated");
  });

  test("sitemap.xml lists every page and chapter", async ({ page, diagnostics }) => {
    const response = await page.request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).toContain("<?xml");
    expect(body).toContain("<urlset");
    for (const route of ROUTES.filter((r) => r !== "/")) {
      expect(body, route).toContain(`<loc>${SITE}${route}</loc>`);
    }
    for (const id of CHAPTERS) {
      expect(body, id).toContain(`<loc>${SITE}/${id}</loc>`);
    }
    expect(body).not.toContain("/showcase");
    expect(body).not.toContain("/architecture");
    diagnostics.breadcrumb("sitemap.xml validated");
  });
});
