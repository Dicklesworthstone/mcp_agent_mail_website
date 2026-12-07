import { test, expect, gotoRoute } from "./fixtures";

/**
 * The live lab runs Agent Mail's own Rust, compiled to WebAssembly, in the page. These tests load
 * it the way a reader does (scroll to it), and check that the engine really answers: every card
 * shows the engine's time for its reply, and the reference card's verdicts are the product's.
 */
test.describe("Live lab", () => {
  test("the engine module is served and cached for good", async ({ page }) => {
    const home = await (await page.request.get("/")).text();
    expect(home).toContain('id="live"');
    const wasm = await page.request.get("/engine/am-engine.wasm");
    expect(wasm.status()).toBe(200);
    expect(wasm.headers()["cache-control"]).toContain("immutable");
    const bytes = await wasm.body();
    // "\0asm": a WebAssembly module.
    expect([...bytes.subarray(0, 4)]).toEqual([0, 0x61, 0x73, 0x6d]);
  });

  test("every card gets an answer from the engine", async ({ page, diagnostics }) => {
    test.slow();
    diagnostics.setRoute("/");
    await gotoRoute(page, "/");
    const lab = page.locator("#live");
    await lab.scrollIntoViewIfNeeded();
    const cards = lab.locator("article");
    await expect(cards).toHaveCount(9);
    for (let i = 0; i < 9; i++) {
      const card = cards.nth(i);
      await card.scrollIntoViewIfNeeded();
      // The badge adds the engine's time once a reply is on screen ("3.6 ms", "400 µs" or "<0.1 ms").
      await expect(card.getByText(/Agent Mail's Rust\s*·?\s*<?\d/)).toBeVisible({ timeout: 30_000 });
      await expect(card.getByText(/could not be downloaded|engine stopped|exited with code/)).toHaveCount(0);
    }
    await expect(lab.locator("aside").getByText(/^\d[\d,]*$/).first()).toBeVisible();
  });

  test("the lease card answers with the reservation index's verdicts", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await gotoRoute(page, "/");
    const card = page.locator("#live article").filter({ hasText: "Will this claim collide?" });
    await card.scrollIntoViewIfNeeded();
    const verdict = card.locator("[data-verdict]");
    await expect(verdict).toContainText("Conflict. GreenCastle holds src/auth/**", { timeout: 30_000 });
    await card.getByRole("button", { name: "src/**", exact: true }).click();
    await expect(verdict).toContainText("BlueLake holds src/db/*.rs");
    await card.getByRole("button", { name: "tests/**", exact: true }).click();
    await expect(verdict).toContainText("Granted");
    await card.getByRole("button", { name: "Shared", exact: true }).click();
    await card.getByRole("button", { name: "docs/*.md", exact: true }).click();
    await expect(verdict).toContainText("Granted. Shared lease on 2 files");
  });
});

test.describe("Jobs", () => {
  test("the tab list moves with the arrow keys and links into the tour", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await gotoRoute(page, "/");
    const jobs = page.locator("#jobs");
    await jobs.scrollIntoViewIfNeeded();
    const tabs = jobs.getByRole("tab");
    await expect(tabs).toHaveCount(8);
    await tabs.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(tabs.nth(1)).toBeFocused();
    await expect(jobs.getByRole("tabpanel")).toContainText("send_message");
    await page.keyboard.press("End");
    await expect(tabs.nth(7)).toHaveAttribute("aria-selected", "true");
    await expect(jobs.getByRole("tabpanel").locator("a")).toHaveAttribute("href", /#console$/);
  });
});
