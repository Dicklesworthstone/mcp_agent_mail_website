# Maintenance Guide

## Structure

The site is one long tour on the home page, split into eight chapters, plus a few plain pages. It is dark, dense and drawn from the product's own data.

| Where | What |
|-------|------|
| `app/page.tsx`, `components/home/tour.tsx`, `components/home/hero.tsx` | The home page: the hero with the live console, then the chapters in order |
| `components/home/ch-*.tsx` | One file per home chapter (`ch-coordination`, `ch-mail`, `ch-leases`, `ch-durability`, `ch-atc`, `ch-console`, `ch-speed`, `ch-start`): its opener, its sections and the copy around its figures. Each renders `<Chapter id="…">` |
| `components/home/parts.tsx` | The page primitives: `Chapter`, `Opener`, `Section`, `Figure`, `Soon` |
| `lib/content.ts` → `chapters` | The chapter list (id, label, colour, title, blurb). The header, footer, sitemap, chapter pages, 404 and share cards all read it; add or rename a chapter here and in `components/home/` together |
| `app/[chapter]/page.tsx` | One prerendered page per chapter (`/mail`, `/atc`, …): the whole tour opened at that chapter, with its own title, description and canonical URL |
| `components/figures/*.tsx` (+ `*.module.css`) | The figures. Each renders one `<Figure>` and takes every number it shows from `lib/facts.ts` |
| `data/*.json` + `lib/facts.ts` | The product facts every page reads its numbers from; see **Data** below |
| `app/globals.css` | The design system: colour tokens, the chapter spectrum (`--k-blue` … `--k-rose`), `--chapter`, type, and the shared classes (`.fig`, `.card`, `.seg`, `.chip`, `.well`, `.micro`, `.page-head`, …) |
| `app/getting-started`, `app/glossary`, `app/spec-explorer`, `app/privacy`, `app/support` | Plain pages. Each sets its own `metadata` (title without the site name, which the layout's template adds; description; `alternates.canonical`), sets `--chapter` on `<main>`, and opens with `<header className="page-head">` holding `.kick`, an `h1.d2` and `.lede` |
| `components/site-header.tsx`, `site-footer.tsx`, `client-shell.tsx`, `app/layout.tsx` | The shell: fixed header with chapter links, footer, scroll reveal and chapter tracking, root metadata and JSON-LD |
| `scripts/share-cards.ts` → `public/share/` | The share cards (Open Graph 1200×630 and X 1200×600) for the home page, each chapter and the plain pages. Run `bun scripts/share-cards.ts` after changing a chapter's title or a number a card shows |
| `scripts/sync-spec-docs.ts` → `public/spec-docs/current/` | The documents the Docs page reads, copied from the Rust repo; see **Docs** below |
| `components/hero-media.tsx`, `components/agent-mail-terminal.tsx`, `lib/agent-mail-wasm.ts`, `public/agent-mail-dashboard/**` | The real Agent Mail console in the hero, compiled to WebAssembly and loaded from digest-checked artifacts |
| `next.config.ts` | Redirects (`/showcase` and `/architecture` moved into home chapters, 308), cache headers and the CSP the WASM console needs |

`app/showcase/`, `app/architecture/`, `components/viz/*` and the older arrays in `lib/content.ts` (`features`, `heroStats`, `credibilityHighlights`, `technicalSurfaceCopy`, …) belong to the previous design. The redirects shadow the two pages and nothing in the redesigned pages renders the rest.

## Content

Copy that is not a number lives in `lib/content.ts`: `siteConfig` (name, URLs, install commands, license), `chapters`, `navItems`, the getting-started FAQ and MCP snippet, `glossaryTerms`, and the JSON-LD generators (`getSoftwareApplicationJsonLd` carries `facts.version`). Numbers come from `lib/facts.ts`, never typed into copy.

### Glossary terms
Each entry in `glossaryTerms` is `{ term, short, long, chapter }`: `short` is a few words, `long` the definition in one or two sentences (`backticks` set code), `chapter` the home chapter that shows it at work. Check a definition against the Rust repo (README, `docs/`, the tool descriptions) before adding it, and use `facts.counts` for any count. `__tests__/navigation.test.ts` enforces the chapter, the sentence count, the concepts the glossary must cover, and the absence of the old site's stale claims.

## Data (product facts)

Numbers, lists and measured evidence about the product come from the Rust repo, recorded into `data/*.json` by `scripts/record-facts.ts`. The JSON is committed, so Vercel builds never need the Rust repo.

### Refreshing
```bash
AM_REPO=../mcp_agent_mail_rust bun scripts/record-facts.ts   # AM_REPO defaults to ../mcp_agent_mail_rust
bunx tsc --noEmit -p .                                        # lib/facts.ts checks the shapes
```
The script only reads: it runs read-only git commands against the Rust repo's HEAD commit (a dirty working tree does not leak in), and optionally reads theme palettes from `../frankentui` (`FTUI_REPO`) or the cargo registry. The same HEAD gives byte-identical files. It prints a summary with every count and its source, cross-checks (installed `am capabilities`, `tokei`), and warnings for anything it could not find; read the warnings before committing.

### Files
| File | Holds |
|------|-------|
| `data/facts.json` | Version, release date, Rust HEAD and date; `counts` (tools, resources, CLI commands and paths, robot commands, doctor verbs, failure modes, TUI screens, themes, clients, verify lanes, flags, web routes, crates, Rust code and lines, tests, e2e suites, fuzz targets, CI workflows, 2026 releases, commits, beads closed); per-crate rows; a `sources` map from each dotted key to its `file:line` or command |
| `data/tools.json` | The 47 MCP tools by cluster with one-line descriptions, 25 resources, 4 macros, robot commands, top-level `am` commands, verify lanes |
| `data/tui.json` | The 16 TUI screens (key, name, summary) and 42 named themes with declared palette colours |
| `data/doctor.json` | The doctor failure-mode registry (id, subsystem, title, auto-fixable) and the doctor verbs |
| `data/clients.json` | The 11 `am setup` platforms with the config files each one writes |
| `data/perf.json` | Measured evidence from checked-in files only, each with units, date, source and caveats |
| `data/history.json` | Monthly and weekly series, every release tag with headlines, and dated milestones with their evidence |

Release headlines and milestones are curated in the script (dates and evidence are read from git); add a headline to `HEADLINES` when a new tag appears, or the script falls back to the tag subject and warns.

### Rule
Copy cites these numbers; it never hard-codes them. Import from `lib/facts.ts` (`facts`, `tools`, `tui`, `doctor`, `clients`, `perf`, `history`, plus `fmt`, `compact` and `source`) and render the value, so a refresh updates every page. When a sentence needs a number the data files do not have, add it to the script with its source rather than typing it into a component. Respect the caveats recorded next to the numbers (`note` fields in `perf.json`, `caveats` in `history.json`).

## Figures

Each figure is `components/figures/<name>.tsx` with its own `<name>.module.css`, placed by a chapter file.
- Frame it with `Figure` from `components/home/parts.tsx` (title, tag, foot) and colour it with `var(--chapter)`, which the chapter sets; agents keep their own colours (`--a-green`, `--a-blue`, …).
- Every number comes from `lib/facts.ts`. A fact the data files lack goes into `scripts/record-facts.ts` with its source, not into the figure.
- Prefer server components; a figure with state is a client component with the state kept small.
- Animate transform and opacity only, settle under `prefers-reduced-motion: reduce`, and pause looping motion off screen.

## Docs (the spec explorer)

The Docs page (`/spec-explorer`) reads the Rust repo's own README and `docs/`, copied into `public/spec-docs/current/`. The registry is `specDocs` in `lib/spec-docs.ts`: each entry names its `source` in the Rust repo, and the README is served in parts, each listing the `##` headings it carries.

```bash
AM_REPO=../mcp_agent_mail_rust bun scripts/sync-spec-docs.ts   # AM_REPO defaults to ../mcp_agent_mail_rust
bun run test                                                    # checks every copy against sync.json
```
- The script reads the Rust repo's HEAD commit only, writes only under `public/spec-docs/current/` and never deletes. It copies the text as is apart from links: a link to another registered document points at its copy, any other relative link becomes a GitHub URL at the copied commit, and anchors match the reader's heading ids. It records the commit and each copy's size and SHA-256 in `public/spec-docs/current/sync.json`.
- It fails if the README gains a `##` heading no part claims. Add the heading to a part in `lib/spec-docs.ts` and run it again.
- To add a document, add an entry with its `source` to `lib/spec-docs.ts` and run the script.
- The older site-authored files directly under `public/spec-docs/` are no longer registered; they stay on disk.

The reference below the reader (`components/spec-explorer/surface-map.tsx`) lists every MCP tool, resource, console screen and robot command from `data/tools.json` and `data/tui.json`, so it moves with `record-facts.ts`.

## Testing

### Unit tests
```bash
bun run test                          # Run once (bunx vitest run --reporter=dot for a compact log)
bun run test:watch                    # Watch mode
```
Tests in `__tests__/` use Vitest + @testing-library/react:
- `site-structure.test.ts`: every chapter has a home section and its own page, the sitemap lists every page, each page has its own canonical URL and title, the redirects land on chapters, and the recorded facts agree with themselves.
- `content.test.ts`, `navigation.test.ts`: content contracts, the docs registry against its copies, the glossary rules, JSON-LD.
- `agent-mail-wasm.test.ts`: the WASM console's artifacts (digests, privacy, no developer paths) and runtime. Never weaken these gates to land a change.

### E2E tests
```bash
bun run test:e2e                                                        # builds, then serves on PLAYWRIGHT_PORT (3100)
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 bunx playwright test --project=chromium   # against a server already running
```
Tests in `e2e/` use Playwright with diagnostics fixtures from `e2e/fixtures.ts`, which also lists the routes every spec crawls. `PLAYWRIGHT_BASE_URL` skips Playwright's own build and server. `PLAYWRIGHT_CHANNEL=chromium` runs the full Chromium build in new-headless mode when the separate headless shell is not installed (`chrome` uses the installed Google Chrome).

### CI
GitHub Actions workflow at `.github/workflows/test.yml` runs type-check, lint and unit tests, then E2E, on every push and pull request to `main` (and by hand from the Actions tab).

## Build/Deploy

```bash
bun run build    # Production build
bun run start    # Serve production build locally
```

Vercel deploys `main`. All pages are statically generated, including one page per chapter.

## Source-Truth Hygiene

- Numbers come from `data/*.json` through `lib/facts.ts`; copy from `lib/content.ts`.
- JSON-LD generators (`getWebSiteJsonLd`, `getSoftwareApplicationJsonLd`, …) are in `lib/content.ts`.
- The navigation model is `chapters` and `navItems` in `lib/content.ts`.
- Docs are copies of the Rust repo's files, refreshed by `scripts/sync-spec-docs.ts`; never edit a copy by hand.
