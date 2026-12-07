import { describe, it, expect } from "vitest";
import {
  chapters,
  siteConfig,
  navItems,
  heroStats,
  features,
  changelog,
  glossaryTerms,
  faq,
} from "@/lib/content";

describe("navItems", () => {
  it("exists and is non-empty", () => {
    expect(navItems).toBeDefined();
    expect(navItems.length).toBeGreaterThan(0);
  });

  it("each item has href and label properties", () => {
    for (const item of navItems) {
      expect(item).toHaveProperty("href");
      expect(item).toHaveProperty("label");
      expect(typeof item.href).toBe("string");
      expect(typeof item.label).toBe("string");
      expect(item.href.length).toBeGreaterThan(0);
      expect(item.label.length).toBeGreaterThan(0);
    }
  });

  it("all hrefs start with /", () => {
    for (const item of navItems) {
      expect(item.href).toMatch(/^\//);
    }
  });

  it("lists the site's pages beside the chapters: home, get started, docs and glossary", () => {
    expect(navItems.map((n) => n.href)).toEqual(["/", "/getting-started", "/spec-explorer", "/glossary"]);
    expect(navItems.find((n) => n.href === "/spec-explorer")?.label).toBe("Docs");
  });
});

describe("chapters", () => {
  it("walk the spectrum in order, each with a unique id, colour and blurb", () => {
    expect(chapters.map((c) => c.id)).toEqual([
      "coordination",
      "mail",
      "leases",
      "durability",
      "atc",
      "console",
      "speed",
      "start",
    ]);
    expect(new Set(chapters.map((c) => c.hex)).size).toBe(chapters.length);
    for (const c of chapters) {
      expect(c.colour).toMatch(/^var\(--k-[a-z]+\)$/);
      expect(c.hex).toMatch(/^#[0-9a-f]{6}$/);
      expect(c.blurb.length, c.id).toBeGreaterThan(60);
    }
  });
});

describe("siteConfig", () => {
  it("url is a valid URL", () => {
    expect(() => new URL(siteConfig.url)).not.toThrow();
    expect(siteConfig.url).toMatch(/^https?:\/\//);
  });
});

describe("features", () => {
  it("all features have unique IDs", () => {
    const ids = features.map((f) => f.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });
});

describe("glossaryTerms", () => {
  it("all glossary terms have unique term values", () => {
    const terms = glossaryTerms.map((g) => g.term);
    const uniqueTerms = new Set(terms);
    expect(uniqueTerms.size).toBe(terms.length);
  });

  it("each term has non-empty short and long descriptions", () => {
    for (const entry of glossaryTerms) {
      expect(entry.term.length).toBeGreaterThan(0);
      expect(entry.short.length).toBeGreaterThan(0);
      expect(entry.long.length).toBeGreaterThan(0);
    }
  });

  it("links every term to a chapter of the home page", () => {
    const ids = new Set<string>(chapters.map((c) => c.id));
    for (const entry of glossaryTerms) {
      expect(ids.has(entry.chapter), `${entry.term} -> ${entry.chapter}`).toBe(true);
    }
    // Every chapter is reachable from the glossary.
    for (const c of chapters) {
      expect(glossaryTerms.some((t) => t.chapter === c.id), c.id).toBe(true);
    }
  });

  it("defines each term in one or two sentences", () => {
    for (const entry of glossaryTerms) {
      // Code spans and version numbers hold full stops that do not end a sentence.
      const prose = entry.long.replace(/`[^`]*`/g, "code").replace(/\d\.\d/g, "0");
      const sentences = prose.split(/[.!?](?:\s+|$)/).filter((s) => s.trim()).length;
      expect(sentences, entry.term).toBeGreaterThanOrEqual(1);
      expect(sentences, entry.term).toBeLessThanOrEqual(2);
    }
  });

  it("covers the concepts the product has today", () => {
    const terms = new Set(glossaryTerms.map((t) => t.term.toLowerCase()));
    for (const needed of [
      "atc (air traffic control)",
      "expected-loss decision",
      "evidence ledger",
      "shadow mode",
      "agent health grade",
      "am doctor",
      "failure mode",
      "durability state",
      "idempotency key",
      "inbox event cursor",
      "delivery receipt",
      "project mailbox",
      "topic",
      "contact policy",
      "product bus",
      "build slot",
      "verify lane",
      "admission receipt",
      "robot mode",
      "toon",
      "search v3 (tantivy)",
      "frankensqlite",
      "write-behind queue",
      "commit coalescer",
      "session-bound identity",
      "registration proof gate",
      "pane identity",
      "human overseer",
      "am setup",
    ]) {
      expect(terms.has(needed), needed).toBe(true);
    }
  });

  it("repeats none of the old site's stale claims", () => {
    // From the audit of the pre-redesign site: counts, install path, license and search engine
    // that the Rust repository no longer supports.
    const text = glossaryTerms.map((t) => `${t.term} ${t.short} ${t.long}`).join("\n");
    expect(text).not.toMatch(/\b38 (?:MCP )?tools\b/i);
    expect(text).not.toMatch(/\b16 (?:robot )?(?:sub)?commands\b/i);
    expect(text).not.toMatch(/\b(?:five|5) themes\b/i);
    expect(text).not.toMatch(/cargo install/i);
    expect(text).not.toMatch(/\bFTS5\b/);
    expect(text).not.toMatch(/MIT License/);
    // Retained stress-campaign figures that no checked-in artifact backs.
    expect(text).not.toMatch(/9\.1x|100 (?:concurrent )?writes|49 (?:RPS|requests)/i);
  });
});

describe("changelog", () => {
  it("is non-empty", () => {
    expect(changelog.length).toBeGreaterThan(0);
  });

  it("each entry has an id, period, title, and items", () => {
    for (const entry of changelog) {
      expect(typeof entry.id).toBe("string");
      expect(entry.id.length).toBeGreaterThan(0);
      expect(typeof entry.period).toBe("string");
      expect(entry.period.length).toBeGreaterThan(0);
      expect(typeof entry.title).toBe("string");
      expect(entry.title.length).toBeGreaterThan(0);
      expect(Array.isArray(entry.items)).toBe(true);
      expect(entry.items.length).toBeGreaterThan(0);
    }
  });

  it("entries have unique IDs", () => {
    const ids = changelog.map((c) => c.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });

  it("items are in phase order (reverse chronological by phase number)", () => {
    // Changelog uses "Phase N" periods; verify they appear in ascending order
    // (earliest phase first, representing reverse-chronological project evolution)
    const phaseNumbers = changelog
      .map((c) => {
        const match = c.period.match(/Phase\s+(\d+)/);
        return match ? parseInt(match[1], 10) : null;
      })
      .filter((n): n is number => n !== null);

    for (let i = 1; i < phaseNumbers.length; i++) {
      expect(phaseNumbers[i]).toBeGreaterThan(phaseNumbers[i - 1]);
    }
  });
});

describe("faq", () => {
  it("is non-empty", () => {
    expect(faq.length).toBeGreaterThan(0);
  });

  it("each item has question and answer strings", () => {
    for (const item of faq) {
      expect(typeof item.question).toBe("string");
      expect(typeof item.answer).toBe("string");
      expect(item.question.length).toBeGreaterThan(0);
      expect(item.answer.length).toBeGreaterThan(0);
    }
  });
});

describe("heroStats", () => {
  it("is non-empty and each stat has required fields", () => {
    expect(heroStats.length).toBeGreaterThan(0);
    for (const stat of heroStats) {
      expect(stat.id).toBeTruthy();
      expect(stat.label).toBeTruthy();
      expect(stat.value).toBeTruthy();
    }
  });

  it("all stats have unique IDs", () => {
    const ids = heroStats.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
