# Maintenance Guide

## Content Updates

All site content lives in `lib/content.ts`. This is the single source of truth.

### Adding features/glossary terms/FAQ
1. Add the entry to the relevant array in `lib/content.ts`
2. Run `bun run test` to verify data contracts
3. Run `bun run build` to verify static generation

### Updating statistics
The `heroStats` and `credibilityHighlights` arrays contain claims that should be re-verified when the upstream `mcp_agent_mail_rust` repo changes significantly. Each `evidenceBackedClaim` has a `source` field pointing to its verification origin.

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

## Visualization Components

All viz components live in `components/viz/` and follow this pattern:
- Use `VizSurface`, `VizControlButton`, `useVizReducedMotion` from `viz-framework.tsx`
- Must be dynamically imported with `{ ssr: false }`
- Wrapped in `SyncContainer` + `Suspense` on pages
- Must respect `prefers-reduced-motion`

### Adding a new visualization
1. Create `components/viz/<name>-viz.tsx` using the viz-framework primitives
2. Add dynamic import to the target page
3. Wrap in `SyncContainer` + `Suspense`

## Testing

### Unit tests
```bash
bun run test          # Run once
bun run test:watch    # Watch mode
```
Tests in `__tests__/` use Vitest + @testing-library/react.

### E2E tests
```bash
bun run test:e2e      # Playwright (requires build first)
```
Tests in `e2e/` use Playwright with diagnostics fixtures from `e2e/fixtures.ts`.

### CI
GitHub Actions workflow at `.github/workflows/test.yml` runs unit + E2E on push/PR to master.

## Build/Deploy

```bash
bun run build    # Production build
bun run start    # Serve production build locally
```

All pages are statically generated except OG/Twitter image routes.

## Source-Truth Hygiene

- `lib/content.ts` is the ONLY place for site copy, data, and structured metadata
- JSON-LD generators (`getWebSiteJsonLd`, `getSoftwareApplicationJsonLd`, etc.) are in content.ts
- Navigation model is defined in `navItems` in content.ts
- Never hardcode copy in components — import from content.ts
