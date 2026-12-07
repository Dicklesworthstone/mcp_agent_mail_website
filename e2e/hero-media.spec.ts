import { test, expect, revealTerminal } from "./fixtures";

test.describe("Hero media module", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
  });

  test("production FrankenTUI WASM surface is rendered", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.goto("/");
    await revealTerminal(page);

    const hero = page.locator("header#top");
    const terminal = hero.getByTestId("hero-agent-mail-terminal");
    await expect(terminal).toBeVisible();
    await expect(hero.getByTestId("hero-agent-mail-canvas")).toBeVisible({ timeout: 30_000 });
    await expect(terminal).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    await expect(hero.getByTestId("hero-dashboard-runtime-status")).toContainText(/dashboard screen ready/i);
    diagnostics.breadcrumb("Production Agent Mail shell and DashboardScreen rendered through FrankenTUI WASM");
  });

  test("desktop embed fills the stage frame at a readable density with a usable tab row", async ({
    page,
    diagnostics,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile-chrome", "Desktop density contract");
    diagnostics.setRoute("/");
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto("/");
    await revealTerminal(page);

    const hero = page.locator("header#top");
    const terminal = hero.getByTestId("hero-agent-mail-terminal");
    await expect(terminal).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    await expect.poll(async () => Number(await terminal.getAttribute("data-terminal-cols"))).toBeGreaterThanOrEqual(140);
    const mirror = hero.getByLabel("Current Agent Mail terminal contents");
    await expect.poll(async () => (await mirror.textContent())?.split("\n")[0] ?? "")
      .toMatch(/Dashboard.*Messages.*Threads.*Agents/i);

    // The console sits in the hero's stage frame, right under its title bar, as wide as the page.
    const frameBox = await hero.locator(".stage-frame").boundingBox();
    const headBox = await hero.locator(".stage-head").boundingBox();
    const demoBox = await hero.getByTestId("hero-tui-demo").boundingBox();
    const terminalBox = await terminal.boundingBox();
    expect(frameBox).not.toBeNull();
    expect(headBox).not.toBeNull();
    expect(demoBox).not.toBeNull();
    expect(terminalBox).not.toBeNull();
    expect(demoBox!.width).toBeGreaterThanOrEqual(1_100);
    expect(Math.abs(demoBox!.width - frameBox!.width)).toBeLessThanOrEqual(4);
    expect(Math.abs(demoBox!.y - (headBox!.y + headBox!.height))).toBeLessThanOrEqual(2);
    expect(terminalBox!.width / terminalBox!.height).toBeGreaterThanOrEqual(1.9);
    expect(terminalBox!.width / terminalBox!.height).toBeLessThanOrEqual(2.1);
    expect(demoBox!.height).toBeGreaterThan(terminalBox!.height);
    await expect(hero.getByTestId("hero-tui-demo")).toHaveAttribute("data-zoom", "1.00");
    diagnostics.breadcrumb("2:1 shell fills the stage frame under its title bar at the default zoom with a usable top tab row");
  });

  test("zoom controls underneath refit the live native terminal", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto("/");
    await revealTerminal(page);

    const hero = page.locator("header#top");
    const demo = hero.getByTestId("hero-tui-demo");
    const terminal = hero.getByTestId("hero-agent-mail-terminal");
    await expect(terminal).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    const defaultCols = Number(await terminal.getAttribute("data-terminal-cols"));
    await expect(demo).toHaveAttribute("data-zoom", "1.00");

    await hero.getByRole("button", { name: "Zoom dashboard in" }).click();
    await expect(demo).toHaveAttribute("data-zoom", "1.10");
    await expect.poll(async () => Number(await terminal.getAttribute("data-terminal-cols")))
      .toBeLessThan(defaultCols);
    await expect(hero.getByRole("button", { name: "Reset dashboard zoom to 100 percent" }))
      .toHaveText("110%");

    await hero.getByRole("button", { name: "Reset dashboard zoom to 100 percent" }).click();
    await expect(demo).toHaveAttribute("data-zoom", "1.00");
    await expect.poll(async () => Number(await terminal.getAttribute("data-terminal-cols")))
      .toBe(defaultCols);

    await hero.getByRole("button", { name: "Zoom dashboard out" }).click();
    await expect(demo).toHaveAttribute("data-zoom", "0.90");
    await expect.poll(async () => Number(await terminal.getAttribute("data-terminal-cols")))
      .toBeGreaterThan(defaultCols);
    diagnostics.breadcrumb("Visible controls below the canvas changed zoom and refit the WASM grid in both directions");
  });

  test("digest-gated runtime assets are fetched once and JavaScript executes from verified bytes", async ({
    page,
    diagnostics,
  }) => {
    diagnostics.setRoute("/");
    const artifactRequests = new Map<string, number>();
    const artifactRequestUrls = new Map<string, URL>();
    const checkedArtifacts = new Set([
      "/agent-mail-dashboard/demo_pack.v1.json",
      "/agent-mail-dashboard/runner/agent_mail_dashboard.js",
      "/agent-mail-dashboard/runner/agent_mail_dashboard_bg.wasm",
      "/agent-mail-dashboard/renderer/FrankenTerm.js",
      "/agent-mail-dashboard/renderer/FrankenTerm_bg.wasm",
      "/agent-mail-dashboard/fonts/pragmasevka-nf-subset.woff2",
    ]);
    page.on("request", (request) => {
      const pathname = new URL(request.url()).pathname;
      if (checkedArtifacts.has(pathname)) {
        artifactRequests.set(pathname, (artifactRequests.get(pathname) ?? 0) + 1);
        artifactRequestUrls.set(pathname, new URL(request.url()));
      }
    });
    await page.goto("/");
    await revealTerminal(page);
    await expect(page.getByTestId("hero-agent-mail-terminal")).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    for (const pathname of checkedArtifacts) {
      expect(artifactRequests.get(pathname), pathname).toBe(1);
      expect(artifactRequestUrls.get(pathname)?.searchParams.get("sha256"), pathname)
        .toMatch(/^[a-f0-9]{64}$/);
    }
    diagnostics.breadcrumb("Each digest-gated runtime/data/font artifact crossed the network exactly once");
  });

  test("verified replay exposes real aggregate counts and synthetic-detail boundary", async ({
    page,
    diagnostics,
  }) => {
    diagnostics.setRoute("/");
    await page.goto("/");
    await revealTerminal(page);

    const hero = page.locator("header#top");
    const summary = hero.getByTestId("hero-dashboard-data-summary");
    const packResponse = await page.request.get("/agent-mail-dashboard/demo_pack.v1.json");
    expect(packResponse.ok()).toBe(true);
    const pack = await packResponse.json() as {
      bootstrap: { db_stats: { projects: number; agents: number; messages: number } };
    };
    const { projects, agents, messages } = pack.bootstrap.db_stats;
    const aggregateCounts = new RegExp(
      `${projects} projects, ${agents} agents, (?:${messages}|${messages + 1}) messages`,
      "i",
    );
    await expect(summary).toContainText(/counters start from a read-only Agent Mail SQLite aggregate export/i);
    await expect(summary).toContainText(/may change as synthetic events run/i);
    await expect(summary).toContainText(/names, paths, messages, and replay events are synthetic/i);
    await expect(summary).toContainText(aggregateCounts, {
      timeout: 30_000,
    });
    await expect(page.getByText(/source db:/i)).toHaveCount(0);
    diagnostics.breadcrumb("Public data provenance and aggregate snapshot counts are visible");
  });

  test("desktop focus keeps the terminal tabs below the fixed site header", async ({
    page,
    diagnostics,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile-chrome", "Desktop fixed-header contract");
    diagnostics.setRoute("/");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await revealTerminal(page);

    const hero = page.locator("header#top");
    const terminal = hero.getByTestId("hero-agent-mail-terminal");
    const canvas = hero.getByTestId("hero-agent-mail-canvas");
    await expect(terminal).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    await canvas.focus();

    await expect(canvas).toBeFocused();
    const focusedCanvasTop = () => canvas.boundingBox().then((box) => box?.y ?? -1);
    // The contract is that the tab row clears the 68 px fixed header (the terminal nudges a canvas
    // that would sit under it down to 96 px). The upper bound only checks that focusing doesn't
    // throw the terminal far down the window; the redesign's hero puts it lower than the old one.
    await expect.poll(focusedCanvasTop).toBeGreaterThanOrEqual(88);
    await expect.poll(focusedCanvasTop).toBeLessThanOrEqual(280);
    diagnostics.breadcrumb("Focusing the tall canvas kept Dashboard's top tab row below the desktop navigation overlay");
  });

  test("terminal accepts keyboard input and pause freezes the deterministic replay", async ({
    page,
    diagnostics,
  }) => {
    diagnostics.setRoute("/");
    await page.goto("/");
    await revealTerminal(page);

    const hero = page.locator("header#top");
    const canvas = hero.getByTestId("hero-agent-mail-canvas");
    const demo = hero.getByTestId("hero-tui-demo");
    await expect(demo).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    await hero.getByRole("button", { name: "Pause dashboard replay" }).click();
    await expect(hero.getByRole("button", { name: "Play dashboard replay" })).toBeVisible();
    const beforeInputFrame = Number(await demo.getAttribute("data-frame-index"));
    await canvas.focus();
    await page.keyboard.press("2");
    await expect(demo).toHaveAttribute("data-active-screen", "messages");
    await expect.poll(async () => Number(await demo.getAttribute("data-frame-index"))).toBeGreaterThan(beforeInputFrame);

    await page.keyboard.press("Tab");
    await expect(demo).toHaveAttribute("data-active-screen", "threads");
    await expect(canvas).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(demo).toHaveAttribute("data-active-screen", "agents");
    await expect(canvas).toBeFocused();

    await page.keyboard.press("Shift+Tab");
    await expect(demo).toHaveAttribute("data-active-screen", "threads");
    await expect(canvas).toBeFocused();

    const liveUpdate = hero.locator("#agent-mail-terminal-screen-reader-status");
    await expect(liveUpdate).not.toBeEmpty();
    expect((await liveUpdate.textContent())?.length ?? Number.POSITIVE_INFINITY).toBeLessThan(500);
    await expect(hero.getByLabel("Current Agent Mail terminal contents")).toContainText(
      /Threads\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i,
    );

    await page.waitForTimeout(900);
    const pausedFrame = await demo.getAttribute("data-frame-index");
    await page.waitForTimeout(900);
    expect(await demo.getAttribute("data-frame-index")).toBe(pausedFrame);
    diagnostics.breadcrumb("Keyboard input rendered and pause held the deterministic frame");
  });

  test("all sixteen shared shell screen shortcuts are live in the browser", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.goto("/");
    await revealTerminal(page);

    const terminal = page.getByTestId("hero-agent-mail-terminal");
    const canvas = page.getByTestId("hero-agent-mail-canvas");
    const mirror = page.getByLabel("Current Agent Mail terminal contents");
    await expect(terminal).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    await canvas.focus();

    const shortcuts = [
      ["2", "messages", /Messages\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["3", "threads", /Threads\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["4", "agents", /Agents\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["5", "search", /Search\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["6", "reservations", /Reservations\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["7", "tool_metrics", /Tool Metrics\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["8", "system_health", /System Health\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["9", "timeline", /Timeline\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["0", "projects", /Projects\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["Shift+Digit1", "contacts", /Contacts\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["Shift+Digit2", "explorer", /Explorer\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["Shift+Digit3", "analytics", /Analytics\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["Shift+Digit4", "attachments", /Attachments\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["Shift+Digit5", "archive_browser", /Archive Browser\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["Shift+Digit6", "atc", /ATC\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i],
      ["1", "dashboard", /Events\s*\(/i],
    ] as const;
    for (const [shortcut, screenName, renderedContent] of shortcuts) {
      await page.keyboard.press(shortcut);
      await expect(terminal, shortcut).toHaveAttribute("data-active-screen", screenName);
      await expect(mirror, `${shortcut} rendered ${screenName}`).toContainText(renderedContent);
      if (screenName !== "dashboard") {
        await expect(mirror, `${shortcut} populated ${screenName}`).toContainText(
          /\b[1-9]\d* records?\b/i,
        );
      }
    }
    diagnostics.breadcrumb("Every shared-shell shortcut changed the WASM screen and rendered screen-specific content");
  });

  test("mouse clicks switch the 100% native top tabs and select public replay rows", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto("/");
    await revealTerminal(page);

    const terminal = page.getByTestId("hero-agent-mail-terminal");
    const canvas = page.getByTestId("hero-agent-mail-canvas");
    const mirror = page.getByLabel("Current Agent Mail terminal contents");
    await expect(terminal).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    await expect(page.getByTestId("hero-tui-demo")).toHaveAttribute("data-zoom", "1.00");
    // Clicks and the wheel aim at cells measured from this box, so the whole canvas must be on
    // screen first: in the redesigned hero its lower rows start below a 1000 px window.
    await canvas.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const box = await canvas.boundingBox();
    const cols = Number(await terminal.getAttribute("data-terminal-cols"));
    const rows = Number(await terminal.getAttribute("data-terminal-rows"));
    expect(box).not.toBeNull();
    expect(cols).toBeGreaterThan(0);
    expect(rows).toBeGreaterThan(0);

    const clickCell = async (x: number, y: number) => {
      await page.mouse.click(
        box!.x + ((x + 0.5) / cols) * box!.width,
        box!.y + ((y + 0.5) / rows) * box!.height,
      );
    };
    const findRenderedCell = async (needle: string) => {
      const lines = (await mirror.textContent() ?? "").split("\n");
      const y = lines.findIndex((line) => line.includes(needle));
      expect(y, `missing rendered terminal text ${needle}`).toBeGreaterThanOrEqual(0);
      const x = lines[y].indexOf(needle);
      expect(x, `missing rendered terminal column for ${needle}`).toBeGreaterThanOrEqual(0);
      return { x, y };
    };

    const toolsFilter = await findRenderedCell("[O:Tools]");
    await clickCell(toolsFilter.x + 3, toolsFilter.y);
    await expect(terminal).toHaveAttribute("data-dashboard-filter", "tools");
    const allFilter = await findRenderedCell("[A:All]");
    await clickCell(allFilter.x + 3, allFilter.y);
    await expect(terminal).toHaveAttribute("data-dashboard-filter", "all");

    // The dashboard built at runner revision e6db8644 no longer draws the "Live Filter [click to
    // edit]" control in the public replay (its Live Search panel shows only a hint), so the old
    // click-and-type step has nothing to click. The filter clicks above, the wheel, help, palette,
    // tab and row-selection steps below still exercise pointer input end to end.
    // The event list starts two rows under its filter buttons; the wheel must land on the list.
    const eventList = await findRenderedCell("[A:All]");
    await page.mouse.move(
      box!.x + ((eventList.x + 8.5) / cols) * box!.width,
      box!.y + ((eventList.y + 2.5) / rows) * box!.height,
    );
    const beforeWheelRevision = Number(await terminal.getAttribute("data-interaction-revision"));
    await page.mouse.wheel(0, -600);
    await expect.poll(async () => Number(await terminal.getAttribute("data-interaction-revision")))
      .toBeGreaterThan(beforeWheelRevision);

    const helpControl = await findRenderedCell("F1");
    await clickCell(helpControl.x, helpControl.y);
    await expect(mirror).toContainText("Help & Keybindings");
    await page.keyboard.press("Escape");
    await expect(mirror).not.toContainText("Help & Keybindings");

    const paletteControl = await findRenderedCell("^P");
    await clickCell(paletteControl.x, paletteControl.y);
    await expect(terminal).toHaveAttribute("data-active-screen", "search");
    // The refreshed runner opens Search with its query field focused, where "1" is text; Escape
    // leaves the field so the next key switches screens.
    await page.keyboard.press("Escape");
    await page.keyboard.press("1");
    await expect(terminal).toHaveAttribute("data-active-screen", "dashboard");

    await clickCell(18, 0);
    await expect(terminal).toHaveAttribute("data-active-screen", "messages");
    await expect(mirror).toContainText(
      /Messages\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i,
    );
    const pointerLatencyMs = await terminal.evaluate((element) => {
      const host = element as HTMLElement;
      return Number(host.dataset.statusPublishedAt) - Number(host.dataset.lastInputAt);
    });
    expect(pointerLatencyMs).toBeGreaterThanOrEqual(0);
    expect(pointerLatencyMs).toBeLessThan(50);

    await clickCell(34, 0);
    await expect(terminal).toHaveAttribute("data-active-screen", "threads");
    await expect(mirror).toContainText(
      /Threads\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i,
    );

    await clickCell(46, 0);
    await expect(terminal).toHaveAttribute("data-active-screen", "agents");
    await expect(mirror).toContainText(
      /Agents\s+PUBLIC REPLAY\s+·\s+READ-ONLY/i,
    );

    await page.keyboard.press("1");
    await expect(terminal).toHaveAttribute("data-active-screen", "dashboard");
    // The tab row's overflow arrow pages to the first tab that doesn't fit. Which one that is
    // depends on the column count, so it is read from the rendered tab row.
    const tabOrder = [
      ["dashboard", "Dashboard"], ["messages", "Messages"], ["threads", "Threads"], ["agents", "Agents"],
      ["search", "Search"], ["reservations", "Reservations"], ["tool_metrics", "Tool Metrics"],
      ["system_health", "System Health"], ["timeline", "Timeline"], ["projects", "Projects"],
      ["contacts", "Contacts"], ["explorer", "Explorer"], ["analytics", "Analytics"],
      ["attachments", "Attachments"], ["archive_browser", "Archive Browser"], ["atc", "ATC"],
    ] as const;
    const tabRow = ((await mirror.textContent()) ?? "").split("\n")[0] ?? "";
    const lastVisible = tabOrder.reduce((last, [, name], i) => (tabRow.includes(name) ? i : last), 0);
    expect(lastVisible, "the tab row must overflow for this step").toBeLessThan(tabOrder.length - 1);
    const [overflowSlug, overflowName] = tabOrder[lastVisible + 1]!;
    await clickCell(cols - 1, 0);
    await expect(terminal).toHaveAttribute("data-active-screen", overflowSlug);
    await expect(mirror).toContainText(new RegExp(`${overflowName}\\s+PUBLIC REPLAY\\s+·\\s+READ-ONLY`, "i"));

    // Row selection is checked on the Explorer, whose first record sits on row 6.
    await page.keyboard.press("@");
    await expect(terminal).toHaveAttribute("data-active-screen", "explorer");
    const beforeRevision = Number(await terminal.getAttribute("data-interaction-revision"));
    // Row 6 is the already-selected first record; choose a later visible row
    // so this assertion proves that list selection actually changed.
    await clickCell(8, 8);
    await expect.poll(async () => Number(await terminal.getAttribute("data-interaction-revision")))
      .toBeGreaterThan(beforeRevision);
    diagnostics.breadcrumb("Canvas pointer input operated Dashboard filters/search/wheel/status controls, switched tabs, paged overflow, and selected a replay row");
  });

  test("one-click fullscreen fills the browser and exits back to the trigger", async ({
    page,
    diagnostics,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile-chrome", "Fullscreen API is browser-shell dependent on mobile");
    diagnostics.setRoute("/");
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto("/");
    await revealTerminal(page);

    const demo = page.getByTestId("hero-tui-demo");
    const enter = page.getByRole("button", { name: "Open dashboard fullscreen" });
    await expect(demo).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    await enter.click();
    await expect(demo).toHaveAttribute("data-fullscreen", "true");
    const box = await demo.boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(Math.abs(box!.width - viewport!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(box!.height - viewport!.height)).toBeLessThanOrEqual(1);
    const terminalBox = await page.getByTestId("hero-agent-mail-terminal").boundingBox();
    expect(terminalBox).not.toBeNull();
    expect(Math.abs(terminalBox!.width - viewport!.width)).toBeLessThanOrEqual(1);
    expect(terminalBox!.height).toBeGreaterThanOrEqual(viewport!.height - 64);

    await page.getByTestId("hero-agent-mail-canvas").focus();
    await page.keyboard.press("Escape");
    await expect(demo).toHaveAttribute("data-fullscreen", "false");
    await expect(page.getByRole("button", { name: "Open dashboard fullscreen" })).toBeFocused();
    diagnostics.breadcrumb("Fullscreen entered at viewport bounds and restored focus on exit");
  });

  test("reduced motion renders a deterministic static frame", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await revealTerminal(page);

    const hero = page.locator("header#top");
    // Under reduced motion the replay control says why it is off (hero-media.tsx replayControlLabel).
    const playButton = hero.getByRole("button", {
      name: "Dashboard replay is paused because reduced motion is enabled",
    });
    await expect(playButton).toBeDisabled();
    await expect(hero.getByTestId("hero-tui-demo")).toHaveAttribute("data-reduced-motion", "true");
    await expect(hero.getByTestId("hero-agent-mail-terminal")).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    diagnostics.breadcrumb("Reduced-motion mode initialized a static WASM frame");
  });

  test("terminal refits the production responsive layout after viewport resize", async ({
    page,
    diagnostics,
  }) => {
    diagnostics.setRoute("/");
    await page.goto("/");
    await revealTerminal(page);

    const hero = page.locator("header#top");
    const canvas = hero.getByTestId("hero-agent-mail-canvas");
    await expect(hero.getByTestId("hero-agent-mail-terminal")).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    const initialWidth = Number(await canvas.getAttribute("width"));
    await page.setViewportSize({ width: 720, height: 740 });
    await expect.poll(async () => Number(await canvas.getAttribute("width"))).not.toBe(initialWidth);
    await expect(canvas).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    diagnostics.breadcrumb("ResizeObserver refit the FrankenTUI canvas without horizontal overflow");
  });

  test("verified-loader failure keeps a privacy-safe static fallback", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.route("**/agent-mail-dashboard/manifest.v1.json", (route) =>
      route.fulfill({ status: 503, contentType: "application/json", body: "{}" }),
    );
    await page.goto("/");
    await revealTerminal(page);

    const hero = page.locator("header#top");
    await expect(hero.getByTestId("hero-dashboard-runtime-status")).toContainText(/interactive terminal unavailable/i, {
      timeout: 30_000,
    });
    await expect(hero.getByTestId("hero-agent-mail-terminal")).toHaveAttribute("aria-busy", "false");
    await expect(hero.getByText(/Interactive dashboard unavailable/i)).toBeVisible();
    await expect(hero.getByText(/no private data was requested/i)).toBeVisible();
    await expect(hero.getByAltText(/Preview of the Agent Mail operations dashboard/i)).toBeVisible();
    diagnostics.breadcrumb("Manifest failure rendered a local poster and privacy-safe error state");
  });

  test("a transient loader failure can be retried without reloading the page", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    let manifestRequests = 0;
    let recoveryEnabled = false;
    await page.route("**/agent-mail-dashboard/manifest.v1.json", async (route) => {
      manifestRequests += 1;
      if (!recoveryEnabled) {
        await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
      } else {
        await route.continue();
      }
    });
    await page.goto("/");
    await revealTerminal(page);

    const terminal = page.getByTestId("hero-agent-mail-terminal");
    const retry = page.getByRole("button", { name: "Retry interactive dashboard" });
    await expect(retry).toBeVisible({ timeout: 30_000 });
    await expect(terminal).toHaveAttribute("aria-busy", "false");
    recoveryEnabled = true;
    await retry.click();
    await expect(terminal).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    expect(manifestRequests).toBeGreaterThanOrEqual(2);
    diagnostics.breadcrumb("Transient manifest failure recovered through the in-place Retry action");
  });

  test("fullscreen API failures are visibly actionable", async ({ page, diagnostics }, testInfo) => {
    test.skip(testInfo.project.name === "mobile-chrome", "Desktop fullscreen error contract");
    diagnostics.setRoute("/");
    await page.goto("/");
    await revealTerminal(page);
    await expect(page.getByTestId("hero-agent-mail-terminal")).toHaveAttribute("data-active-screen", "dashboard", {
      timeout: 30_000,
    });
    await page.getByTestId("hero-tui-demo").evaluate((element) => {
      Object.defineProperty(element, "requestFullscreen", {
        configurable: true,
        value: () => Promise.reject(new Error("blocked for test")),
      });
    });

    await page.getByRole("button", { name: "Open dashboard fullscreen" }).click();
    await expect(page.getByTestId("hero-tui-demo").getByRole("status")).toHaveText(/fullscreen is unavailable/i);
    diagnostics.breadcrumb("A rejected fullscreen request produced visible status text beside the trigger");
  });

  test("intermediate and narrow viewports do not overlap or clip the hero", async ({ page, diagnostics }, testInfo) => {
    test.skip(testInfo.project.name === "mobile-chrome", "Explicit responsive viewport contract");
    diagnostics.setRoute("/");
    await page.setViewportSize({ width: 1_050, height: 900 });
    await page.goto("/");
    await revealTerminal(page);
    const stage = page.locator("header#top .stage-frame");
    const stageBox = await stage.boundingBox();
    expect(stageBox).not.toBeNull();
    expect(stageBox!.x).toBeGreaterThanOrEqual(-1);
    expect(stageBox!.x + stageBox!.width).toBeLessThanOrEqual(1_051);

    await page.setViewportSize({ width: 320, height: 740 });
    const heading = page.locator("header#top h1");
    const headingBox = await heading.boundingBox();
    expect(headingBox).not.toBeNull();
    expect(headingBox!.x).toBeGreaterThanOrEqual(-1);
    expect(headingBox!.x + headingBox!.width).toBeLessThanOrEqual(321);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    diagnostics.breadcrumb("The 1050px stage frame and the 320px headline stayed inside the viewport");
  });

  test("artifact-integrity failure stops before WASM execution and uses the safe fallback", async ({
    page,
    diagnostics,
  }) => {
    diagnostics.setRoute("/");
    await page.route("**/agent-mail-dashboard/runner/agent_mail_dashboard_bg.wasm?**", async (route) => {
      const response = await route.fetch();
      const body = await response.body();
      body[0] ^= 0xff;
      await route.fulfill({ response, body });
    });
    await page.goto("/");
    await revealTerminal(page);

    const hero = page.locator("header#top");
    await expect(hero.getByTestId("hero-dashboard-runtime-status")).toContainText(/interactive terminal unavailable/i, {
      timeout: 30_000,
    });
    const fallback = hero.getByText("Interactive dashboard unavailable").locator("..");
    await expect(fallback.getByText(/failed SHA-256 verification/i)).toBeVisible();
    await expect(fallback.getByText(/no private data was requested/i)).toBeVisible();
    diagnostics.breadcrumb("A mutated WASM response failed closed at the SHA-256 gate");
  });

  test("controls form a compact toolbar underneath the terminal", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.goto("/");
    await revealTerminal(page);

    const demo = page.getByTestId("hero-tui-demo");
    const terminal = page.getByTestId("hero-agent-mail-terminal");
    const controls = page.getByTestId("hero-dashboard-controls");
    await expect(terminal).toHaveAttribute("data-active-screen", "dashboard", { timeout: 30_000 });
    const demoBox = await demo.boundingBox();
    const terminalBox = await terminal.boundingBox();
    const controlsBox = await controls.boundingBox();
    expect(demoBox).not.toBeNull();
    expect(terminalBox).not.toBeNull();
    expect(controlsBox).not.toBeNull();
    expect(controlsBox!.y).toBeGreaterThanOrEqual(terminalBox!.y + terminalBox!.height - 1);
    expect(controlsBox!.height).toBeLessThanOrEqual(64);
    expect(Math.abs(demoBox!.height - terminalBox!.height - controlsBox!.height)).toBeLessThanOrEqual(2);
    diagnostics.breadcrumb("Pause/reset/zoom/fullscreen controls sit in a compact toolbar below the live terminal");
  });
});

test.describe("Hero stage around the console", () => {
  test("says in plain sight that the console is real and its details synthetic", async ({ page, diagnostics }) => {
    diagnostics.setRoute("/");
    await page.goto("/");
    await revealTerminal(page);

    const stage = page.locator("header#top .stage");
    await expect(stage.locator(".stage-head")).toContainText(/compiled to WebAssembly/i);
    await expect(stage.locator(".stage-note")).toContainText(/not a video/i);
    await expect(stage.locator(".stage-note")).toContainText(/synthetic/i);
    diagnostics.breadcrumb("The stage names the real console and its synthetic details");
  });
});
