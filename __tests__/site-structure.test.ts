/**
 * The redesigned site's structure: the chapters, the pages, what search engines are told about
 * them, and the recorded product facts every page reads its numbers from.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { Metadata } from "next";
import { describe, expect, it, vi } from "vitest";
import { chapters, siteConfig } from "@/lib/content";
import { clients, doctor, facts, tools, tui } from "@/lib/facts";

// The pages' metadata is what is under test, not the tour and figures they render, which other
// suites cover and which pull in the whole home page.
vi.mock("@/components/home/tour", () => ({ default: () => null }));
vi.mock("@/components/figures/install", () => ({ default: () => null }));
vi.mock("@/components/figures/quick-start", () => ({ default: () => null }));
vi.mock("@/components/figures/clients", () => ({ default: () => null }));

const root = process.cwd();

/** Every page route under app/, with the dynamic chapter route expanded to its chapters. */
function pageRoutes(): string[] {
  const routes: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name === "page.tsx") {
        const segments = relative(join(root, "app"), dir).split(sep).filter(Boolean);
        if (segments.includes("[chapter]")) routes.push(...chapters.map((c) => `/${c.id}`));
        else routes.push(`/${segments.join("/")}`);
      }
    }
  };
  walk(join(root, "app"));
  return routes;
}

async function redirectSources(): Promise<Map<string, string>> {
  const config = (await import("@/next.config")).default;
  const list = (await config.redirects?.()) ?? [];
  return new Map(list.map((r) => [r.source, r.destination]));
}

describe("chapters", () => {
  it("each has a section on the home page, in the order the header lists them", () => {
    const tour = readFileSync(join(root, "components/home/tour.tsx"), "utf8");
    const imports = new Map(
      [...tour.matchAll(/import (\w+) from "@\/components\/home\/(ch-[\w-]+)";/g)].map((m) => [m[1]!, m[2]!]),
    );
    const rendered = [...tour.matchAll(/<(\w+) \/>/g)].map((m) => m[1]!).filter((name) => imports.has(name));
    const sectionIds = rendered.map((name) => {
      const source = readFileSync(join(root, "components/home", `${imports.get(name)}.tsx`), "utf8");
      const id = /<Chapter id="([\w-]+)">/.exec(source)?.[1];
      expect(id, `${imports.get(name)}.tsx renders a <Chapter id>`).toBeDefined();
      expect(source, `${imports.get(name)}.tsx opens with its own chapter`).toContain(`id="${id}"`);
      return id;
    });
    expect(sectionIds).toEqual(chapters.map((c) => c.id));
  });

  it("each has its own page, with its own title and canonical URL", async () => {
    const page = await import("@/app/[chapter]/page");
    expect(page.dynamicParams).toBe(false);
    expect(page.generateStaticParams()).toEqual(chapters.map((c) => ({ chapter: c.id })));
    for (const c of chapters) {
      const meta = await page.generateMetadata({ params: Promise.resolve({ chapter: c.id }) });
      expect(meta.alternates?.canonical, c.id).toBe(`/${c.id}`);
      expect(meta.title, c.id).toEqual({ absolute: `${c.title} · ${siteConfig.name}` });
      expect(meta.description, c.id).toBe(c.blurb);
    }
  });

  it("are the destinations of the pages the redesign folded into the home page", async () => {
    const redirects = await redirectSources();
    const ids = new Set<string>(chapters.map((c) => c.id));
    for (const source of ["/showcase", "/architecture"]) {
      const destination = redirects.get(source);
      expect(destination, source).toMatch(/^\/#[\w-]+$/);
      expect(ids.has(destination!.slice(2)), source).toBe(true);
    }
    const config = (await import("@/next.config")).default;
    for (const r of (await config.redirects?.()) ?? []) expect(r.permanent, r.source).toBe(true);
  });
});

describe("sitemap", () => {
  it("lists every page once, apart from the ones that redirect", async () => {
    const sitemap = (await import("@/app/sitemap")).default;
    const base = siteConfig.url.replace(/\/$/, "");
    const listed = sitemap().map((entry) => entry.url.slice(base.length) || "/");
    const redirected = await redirectSources();
    const expected = pageRoutes().filter((route) => !redirected.has(route));
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual([...expected].sort());
    for (const route of ["/privacy", "/support"]) expect(listed, route).toContain(route);
  });

  it("dates every entry by the Rust commit its facts were recorded from", async () => {
    const sitemap = (await import("@/app/sitemap")).default;
    for (const entry of sitemap()) {
      expect(new Date(entry.lastModified!).toISOString()).toBe(new Date(facts.rustHead.date).toISOString());
    }
  });
});

describe("page metadata", () => {
  const pages: Array<[route: string, load: () => Promise<{ metadata: Metadata }>]> = [
    ["/getting-started", () => import("@/app/getting-started/page")],
    ["/glossary", () => import("@/app/glossary/page")],
    ["/spec-explorer", () => import("@/app/spec-explorer/page")],
    ["/privacy", () => import("@/app/privacy/page")],
    ["/support", () => import("@/app/support/page")],
  ];

  for (const [route, load] of pages) {
    it(`${route} has its own canonical URL, title and description`, async () => {
      const { metadata } = await load();
      expect(metadata.alternates?.canonical).toBe(route);
      // The layout's template appends the site name; a page that adds it too doubles it.
      expect(typeof metadata.title).toBe("string");
      expect(metadata.title as string).not.toContain(siteConfig.name);
      expect((metadata.description ?? "").length).toBeGreaterThan(40);
    });
  }

  it("the home page claims the root as its canonical URL", async () => {
    const { metadata } = await import("@/app/page");
    expect(metadata.alternates?.canonical).toBe("/");
    expect(metadata.title).toEqual({ absolute: siteConfig.title });
  });
});

describe("recorded facts", () => {
  it("are all positive whole numbers", () => {
    // Counts that are legitimately zero at some commits: none since the release when recorded at a
    // release tag, none tombstoned in a fresh tracker.
    const mayBeZero = new Set(["commitsSinceRelease", "beadsTombstoned"]);
    for (const [key, value] of Object.entries(facts.counts)) {
      expect(Number.isInteger(value), key).toBe(true);
      if (mayBeZero.has(key)) expect(value, key).toBeGreaterThanOrEqual(0);
      else expect(value, key).toBeGreaterThan(0);
    }
    expect(facts.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(facts.rustHead.sha).toMatch(/^[0-9a-f]{40}$/);
    expect(Number.isNaN(Date.parse(facts.released))).toBe(false);
  });

  it("agree with the lists they were counted from", () => {
    expect(tools.tools).toHaveLength(facts.counts.tools);
    expect(tools.resources).toHaveLength(facts.counts.resources);
    expect(tools.macros).toHaveLength(facts.counts.macros);
    expect(tools.robot).toHaveLength(facts.counts.robotCommands);
    expect(tools.commands).toHaveLength(facts.counts.cliCommands);
    expect(tui.screens).toHaveLength(facts.counts.tuiScreens);
    expect(tui.themes).toHaveLength(facts.counts.themes);
    expect(clients.clients).toHaveLength(facts.counts.clients);
    expect(doctor.modes).toHaveLength(facts.counts.failureModes);
    expect(doctor.modes.filter((m) => m.autoFixable)).toHaveLength(facts.counts.autoFixable);
    expect(doctor.verbs).toHaveLength(facts.counts.doctorVerbs);
    expect(facts.clusters.reduce((n, c) => n + c.count, 0)).toBe(facts.counts.tools);
    for (const cluster of facts.clusters) {
      expect(tools.tools.filter((t) => t.cluster === cluster.id), cluster.id).toHaveLength(cluster.count);
    }
  });

  it("give each tool, resource, screen and robot command a unique name", () => {
    for (const [label, names] of [
      ["tools", tools.tools.map((t) => t.name)],
      ["resources", tools.resources.map((r) => r.uri)],
      ["screens", tui.screens.map((s) => s.name)],
      ["screen keys", tui.screens.map((s) => s.key)],
      ["robot commands", tools.robot.map((r) => r.name)],
    ] as const) {
      expect(new Set(names).size, label).toBe(names.length);
    }
  });
});
