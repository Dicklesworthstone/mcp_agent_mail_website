"use client";

import Link from "next/link";
import {
  Fragment,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ColumnDef,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { motion, AnimatePresence, useReducedMotion } from "@/components/motion";
import { AlertCircle, ArrowLeft, ArrowUpRight, Check, Copy, Loader2 } from "lucide-react";
import { marked } from "marked";
import { cn, isInternalHref, isTextInputLike, toSafeHref } from "@/lib/utils";
import {
  specDocs,
  specCategories,
  specHeadingId,
  type SpecDoc,
  type SpecCategory,
  resolveSpecDocFromHref,
  toSpecExplorerHref,
} from "@/lib/spec-docs";
import synced from "@/public/spec-docs/current/sync.json";
import SpecSearch from "./spec-search";
import s from "./spec-viewer.module.css";

// The copies are the Rust repo's own Markdown, hard-wrapped at about 80 columns: a single
// newline is a space, as on GitHub.
marked.setOptions({
  gfm: true,
  breaks: false,
});

const CATEGORY_COUNTS: Record<SpecCategory, number> = Object.fromEntries(
  specCategories.map((cat) => [cat, specDocs.filter((doc) => doc.category === cat).length]),
) as Record<SpecCategory, number>;

const PANEL_TRANSITION = { duration: 0.2, ease: "easeOut" } as const;
/** A registered file under public/spec-docs/, optionally in one sub-folder ("current/X.md"). */
const SPEC_DOC_FILENAME_PATTERN = /^(?:[a-z0-9-]+\/)?[A-Za-z0-9._-]+\.md$/;
const DOC_QUERY_PARAM = "doc";
const CATEGORY_QUERY_PARAM = "category";
const SEARCH_QUERY_PARAM = "q";
const DESKTOP_SPEC_MEDIA_QUERY = "(min-width: 1024px)";

type GroupedDocs = Partial<Record<SpecCategory, SpecDoc[]>>;

type SidebarItem =
  | { id: string; type: "heading"; category: SpecCategory }
  | { id: string; type: "doc"; category: SpecCategory; doc: SpecDoc };

type MarkdownToken = ReturnType<typeof marked.lexer>[number];

type MarkdownInlineToken = {
  type: string;
  raw?: string;
  text?: string;
  href?: string;
  title?: string | null;
  depth?: number;
  tokens?: MarkdownInlineToken[];
};

type MarkdownListItem = {
  text?: string;
  tokens?: MarkdownToken[];
};

type MarkdownTableCell = {
  text?: string;
  tokens?: MarkdownInlineToken[];
};

type ParsedDocSection = {
  id: string;
  title: string;
  /** The heading's inline Markdown, so a `code` span in it renders as code. */
  titleTokens: MarkdownInlineToken[];
  /** The heading as plain text, for the jump links and the rail. */
  label: string;
  blocks: MarkdownToken[];
};

type ParsedSpecDoc = {
  leadQuote: Extract<MarkdownToken, { type: "blockquote" }> | null;
  preamble: MarkdownToken[];
  sections: ParsedDocSection[];
  stats: {
    sectionCount: number;
    codeBlocks: number;
    tableCount: number;
    linkCount: number;
    wordCount: number;
    readMinutes: number;
  };
};

type ViewerUrlState = {
  category: SpecCategory | "All";
  docSlug: string | null;
  fragment: string | null;
  query: string;
};

/** Sections take turns through four colours of the chapters' spectrum, set as --tone. */
const SECTION_TONES = ["var(--k-blue)", "var(--k-cyan)", "var(--k-teal)", "var(--k-amber)"] as const;

const DOC_INDEX_BY_FILENAME = new Map(specDocs.map((doc) => [doc.filename.toLowerCase(), doc]));
const DOC_INDEX_BY_SLUG = new Map(specDocs.map((doc) => [doc.slug, doc]));

function isSpecCategory(value: string): value is SpecCategory {
  return specCategories.includes(value as SpecCategory);
}

function defaultViewerUrlState(): ViewerUrlState {
  return {
    category: "All",
    docSlug: null,
    fragment: null,
    query: "",
  };
}

function parseViewerUrlState(url: URL): ViewerUrlState {
  const nextState = defaultViewerUrlState();
  const docSlug = url.searchParams.get(DOC_QUERY_PARAM)?.trim() ?? "";
  const category = url.searchParams.get(CATEGORY_QUERY_PARAM)?.trim() ?? "";
  const query = url.searchParams.get(SEARCH_QUERY_PARAM) ?? "";
  const fragment = url.hash.replace(/^#/, "").trim();

  if (docSlug && DOC_INDEX_BY_SLUG.has(docSlug)) {
    nextState.docSlug = docSlug;
  }

  if (category && isSpecCategory(category)) {
    nextState.category = category;
  }

  if (query.trim()) {
    nextState.query = query;
  }

  if (fragment) {
    nextState.fragment = fragment;
  }

  return nextState;
}

function readViewerUrlState(): ViewerUrlState {
  if (typeof window === "undefined") {
    return defaultViewerUrlState();
  }

  return parseViewerUrlState(new URL(window.location.href));
}

function currentBrowserRelativeUrl(): string {
  if (typeof window === "undefined") {
    return "/spec-explorer";
  }

  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

function buildViewerRelativeUrl(state: ViewerUrlState): string {
  if (typeof window === "undefined") {
    return "/spec-explorer";
  }

  const url = new URL(window.location.href);
  url.searchParams.delete(DOC_QUERY_PARAM);
  url.searchParams.delete(CATEGORY_QUERY_PARAM);
  url.searchParams.delete(SEARCH_QUERY_PARAM);

  if (state.docSlug) {
    url.searchParams.set(DOC_QUERY_PARAM, state.docSlug);
  }

  if (state.category !== "All") {
    url.searchParams.set(CATEGORY_QUERY_PARAM, state.category);
  }

  if (state.query.trim()) {
    url.searchParams.set(SEARCH_QUERY_PARAM, state.query.trim());
  }

  if (state.docSlug) {
    url.hash = state.fragment ? `#${state.fragment}` : "";
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

async function loadSpecDocSource(filename: string, signal?: AbortSignal): Promise<string> {
  if (!SPEC_DOC_FILENAME_PATTERN.test(filename)) {
    throw new Error("Invalid spec document filename");
  }

  const response = await fetch(`/spec-docs/${filename.split("/").map(encodeURIComponent).join("/")}`, { signal });
  if (!response.ok) {
    throw new Error(`Failed to load ${filename}`);
  }

  return response.text();
}

const slugifyHeading = specHeadingId;

/** The id parseSpecDoc gave each `###`/`####` heading, unique within its document. */
const HEADING_IDS = new WeakMap<object, string>();

function extractFragmentId(href: string): string | null {
  const hashIndex = href.indexOf("#");
  if (hashIndex < 0) return null;

  const fragment = href.slice(hashIndex + 1).trim();
  return fragment ? fragment : null;
}

function getInlineTokens(value: { tokens?: unknown } | null | undefined): MarkdownInlineToken[] {
  return Array.isArray(value?.tokens) ? (value.tokens as MarkdownInlineToken[]) : [];
}

function getBlockTokens(value: { tokens?: unknown } | null | undefined): MarkdownToken[] {
  return Array.isArray(value?.tokens) ? (value.tokens as MarkdownToken[]) : [];
}

function hasTokenList(value: unknown): value is { tokens?: unknown } {
  return typeof value === "object" && value !== null && "tokens" in value;
}

function countWords(markdown: string): number {
  const plainText = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/[#>*_\-|\[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!plainText) return 0;
  return plainText.split(" ").filter(Boolean).length;
}

function flattenInlineText(tokens: MarkdownInlineToken[]): string {
  return tokens
    .map((token) => {
      if (token.type === "br") return " ";
      if (token.type === "strong" || token.type === "em" || token.type === "link") {
        return flattenInlineText(token.tokens ?? []);
      }
      return token.text ?? token.raw ?? "";
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function flattenBlockText(tokens: MarkdownToken[]): string {
  return tokens
    .map((token) => {
      switch (token.type) {
        case "paragraph":
        case "heading":
        case "text":
          return flattenInlineText(getInlineTokens(token));
        case "blockquote":
          return flattenBlockText(getBlockTokens(token));
        case "list":
          return ((token.items as MarkdownListItem[] | undefined) ?? [])
            .map((item) => flattenBlockText(item.tokens ?? []))
            .join(" ");
        case "table": {
          const header = (token.header as MarkdownTableCell[] | undefined) ?? [];
          const rows = (token.rows as MarkdownTableCell[][] | undefined) ?? [];
          return [
            ...header.map((cell) => flattenInlineText(cell.tokens ?? [])),
            ...rows.flat().map((cell) => flattenInlineText(cell.tokens ?? [])),
          ].join(" ");
        }
        case "code":
          return token.text ?? "";
        default:
          return "text" in token && typeof token.text === "string" ? token.text : "";
      }
    })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function countInlineLinks(tokens: MarkdownInlineToken[]): number {
  return tokens.reduce((count, token) => {
    if (token.type === "link") {
      return count + 1 + countInlineLinks(token.tokens ?? []);
    }
    return count + countInlineLinks(token.tokens ?? []);
  }, 0);
}

function summarizeDocStats(tokens: MarkdownToken[], markdown: string): ParsedSpecDoc["stats"] {
  let codeBlocks = 0;
  let tableCount = 0;
  let linkCount = 0;

  const walk = (blocks: MarkdownToken[]) => {
    for (const token of blocks) {
      switch (token.type) {
        case "paragraph":
        case "heading":
        case "text":
          linkCount += countInlineLinks(getInlineTokens(token));
          break;
        case "blockquote":
          walk(getBlockTokens(token));
          break;
        case "list":
          for (const item of (token.items as MarkdownListItem[] | undefined) ?? []) {
            walk(item.tokens ?? []);
          }
          break;
        case "table": {
          tableCount += 1;
          const header = (token.header as MarkdownTableCell[] | undefined) ?? [];
          const rows = (token.rows as MarkdownTableCell[][] | undefined) ?? [];
          for (const cell of header) {
            linkCount += countInlineLinks(cell.tokens ?? []);
          }
          for (const row of rows) {
            for (const cell of row) {
              linkCount += countInlineLinks(cell.tokens ?? []);
            }
          }
          break;
        }
        case "code":
          codeBlocks += 1;
          break;
        default:
          break;
      }
    }
  };

  walk(tokens);

  const wordCount = countWords(markdown);
  return {
    sectionCount: tokens.filter((token) => token.type === "heading" && token.depth === 2).length,
    codeBlocks,
    tableCount,
    linkCount,
    wordCount,
    readMinutes: Math.max(1, Math.ceil(wordCount / 220)),
  };
}

function parseSpecDoc(markdown: string): ParsedSpecDoc {
  const tokens = marked.lexer(markdown).filter((token) => token.type !== "space") as MarkdownToken[];
  const workingTokens = [...tokens];

  // The document's own title: the header above the reader already shows it.
  if (workingTokens[0]?.type === "heading" && workingTokens[0].depth === 1) {
    workingTokens.shift();
  }

  let leadQuote: Extract<MarkdownToken, { type: "blockquote" }> | null = null;
  if (workingTokens[0]?.type === "blockquote") {
    leadQuote =
      (workingTokens.shift() as Extract<MarkdownToken, { type: "blockquote" }> | undefined) ??
      null;
  }

  const preamble: MarkdownToken[] = [];
  const sections: ParsedDocSection[] = [];
  let currentSection: ParsedDocSection | null = null;
  // A heading that repeats ("### Detection" once per scenario) gets GitHub's -1, -2 suffix, so
  // every id in the document stays unique; the first keeps the plain id the copies link to.
  const usedIds = new Map<string, number>();
  const uniqueHeadingId = (text: string) => {
    const base = slugifyHeading(text);
    const seen = usedIds.get(base) ?? 0;
    usedIds.set(base, seen + 1);
    return seen === 0 ? base : `${base}-${seen}`;
  };

  for (const token of workingTokens) {
    if (token.type === "heading" && token.depth > 2) {
      HEADING_IDS.set(token, uniqueHeadingId(token.text));
    }
    if (token.type === "heading" && token.depth === 2) {
      if (currentSection) {
        sections.push(currentSection);
      }

      const titleTokens = getInlineTokens(token);
      currentSection = {
        id: uniqueHeadingId(token.text),
        title: token.text,
        titleTokens,
        label: flattenInlineText(titleTokens) || token.text,
        blocks: [],
      };
      continue;
    }

    if (currentSection) {
      currentSection.blocks.push(token);
    } else {
      preamble.push(token);
    }
  }

  if (currentSection) {
    sections.push(currentSection);
  }

  return {
    leadQuote,
    preamble,
    sections,
    stats: summarizeDocStats(tokens, markdown),
  };
}

function getSectionTone(index: number): string {
  return SECTION_TONES[index % SECTION_TONES.length] ?? SECTION_TONES[0];
}

function toneStyle(index: number): CSSProperties {
  return { "--tone": getSectionTone(index) } as CSSProperties;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * A section's name for the jump links and the rail, which print its number beside it: a heading
 * that numbers itself by its position ("3. Register an agent") drops that number there.
 */
function navLabel(section: ParsedDocSection, index: number): string {
  const match = /^(\d{1,3})[.)]\s+(.+)$/.exec(section.label);
  return match && Number(match[1]) === index + 1 ? match[2] : section.label;
}

function sectionKind(title: string): "default" | "jargon" | "read-next" | "site-links" {
  const normalized = title.trim().toLowerCase();
  if (normalized === "jargon anchors") return "jargon";
  if (normalized === "what to read next") return "read-next";
  if (normalized === "where to see it on the site") return "site-links";
  return "default";
}

function findFirstLinkToken(tokens: MarkdownInlineToken[]): MarkdownInlineToken | null {
  for (const token of tokens) {
    if (token.type === "link") {
      return token;
    }
    const nested = findFirstLinkToken(token.tokens ?? []);
    if (nested) return nested;
  }

  return null;
}

function getListItemInlineTokens(item: MarkdownListItem): MarkdownInlineToken[] {
  const paragraphLike = (item.tokens ?? []).find((token) =>
    token.type === "paragraph" || token.type === "text",
  );
  return hasTokenList(paragraphLike) ? getInlineTokens(paragraphLike) : [];
}

function formatRouteLabel(href: string): string {
  const [pathname, fragment = ""] = href.split("#");
  const section = pathname.replace(/^\//, "") || "home";
  const sectionLabel = section
    .split("/")
    .filter(Boolean)
    .map((part) => part.split("-").map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1)).join(" "))
    .join(" / ");

  if (!fragment) return sectionLabel;

  const fragmentLabel = fragment
    .split("-")
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");

  return `${sectionLabel} / ${fragmentLabel}`;
}

export default function SpecViewer() {
  const queryClient = useQueryClient();
  const prefersReducedMotion = useReducedMotion();
  const initialUrlStateRef = useRef<ViewerUrlState | null>(null);
  if (initialUrlStateRef.current === null) {
    initialUrlStateRef.current = readViewerUrlState();
  }

  const initialUrlState = initialUrlStateRef.current;
  const historyModeRef = useRef<"push" | "replace">("replace");
  const suppressUrlSyncRef = useRef(false);
  const [isDesktop, setIsDesktop] = useState(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia(DESKTOP_SPEC_MEDIA_QUERY).matches,
  );
  const [activeDocSlug, setActiveDocSlug] = useState<string | null>(initialUrlState.docSlug);
  const [searchQuery, setSearchQuery] = useState(initialUrlState.query);
  const [activeCategory, setActiveCategory] = useState<SpecCategory | "All">(initialUrlState.category);
  const [requestedFragment, setRequestedFragment] = useState<string | null>(initialUrlState.fragment);
  const [currentSectionFragment, setCurrentSectionFragment] = useState<string | null>(
    initialUrlState.fragment,
  );
  const activeDoc = useMemo(
    () => (activeDocSlug ? DOC_INDEX_BY_SLUG.get(activeDocSlug) ?? null : null),
    [activeDocSlug],
  );

  const specColumns = useMemo<ColumnDef<SpecDoc>[]>(
    () => [
      { accessorKey: "title" },
      { accessorKey: "description" },
      { accessorKey: "category" },
      { accessorKey: "order" },
      { accessorKey: "filename" },
    ],
    [],
  );

  const categoryFilter = useMemo(
    () => activeCategory === "All" ? [] : [{ id: "category", value: activeCategory }],
    [activeCategory],
  );

  // eslint-disable-next-line react-hooks/incompatible-library
  const specTable = useReactTable({
    data: specDocs,
    columns: specColumns,
    state: {
      globalFilter: searchQuery,
      columnFilters: categoryFilter,
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    globalFilterFn: (row, _columnId, filterValue) => {
      const query = String(filterValue ?? "").trim().toLowerCase();
      if (!query) return true;

      const { title, description, category } = row.original;
      return (
        title.toLowerCase().includes(query) ||
        description.toLowerCase().includes(query) ||
        category.toLowerCase().includes(query)
      );
    },
  });

  const filteredRows = specTable.getFilteredRowModel().rows;
  const filteredDocs = useMemo(
    () => filteredRows.map((row) => row.original).toSorted((a, b) => a.order - b.order),
    [filteredRows],
  );

  const groupedDocs = useMemo<GroupedDocs>(() => {
    const groups: GroupedDocs = {};
    for (const doc of filteredDocs) {
      const category = doc.category as SpecCategory;
      const docsInCategory = groups[category] ?? [];
      docsInCategory.push(doc);
      groups[category] = docsInCategory;
    }
    return groups;
  }, [filteredDocs]);

  const activeFilename = activeDoc?.filename ?? null;
  const { data: source = "", isPending: loading, error: queryError } = useQuery({
    queryKey: ["spec-doc", activeFilename],
    queryFn: ({ signal }) =>
      activeFilename ? loadSpecDocSource(activeFilename, signal) : Promise.resolve(""),
    enabled: Boolean(activeFilename),
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const error = queryError instanceof Error ? queryError.message : null;

  const prefetchDoc = useCallback(
    (doc: SpecDoc) => {
      void queryClient.prefetchQuery({
        queryKey: ["spec-doc", doc.filename],
        queryFn: ({ signal }) => loadSpecDocSource(doc.filename, signal),
        staleTime: Infinity,
        gcTime: Infinity,
      });
    },
    [queryClient],
  );

  const applyViewerUrlState = useCallback((state: ViewerUrlState) => {
    suppressUrlSyncRef.current = true;
    setSearchQuery(state.query);
    setActiveCategory(state.category);
    setActiveDocSlug(state.docSlug);
    setRequestedFragment(state.fragment);
    setCurrentSectionFragment(state.fragment);
  }, []);

  const openDoc = useCallback((doc: SpecDoc, fragment?: string | null) => {
    historyModeRef.current = "push";
    const normalizedFragment = fragment ? fragment.replace(/^#/, "") : null;
    setActiveCategory(doc.category as SpecCategory);
    setRequestedFragment(normalizedFragment);
    setCurrentSectionFragment(normalizedFragment);
    setActiveDocSlug(doc.slug);
  }, []);

  const closeDoc = useCallback((historyMode: "push" | "replace" = "push") => {
    historyModeRef.current = historyMode;
    setActiveDocSlug(null);
    setRequestedFragment(null);
    setCurrentSectionFragment(null);
  }, []);

  useEffect(() => {
    if (!activeDoc) return;

    const activeIndex = filteredDocs.findIndex((doc) => doc.slug === activeDoc.slug);
    if (activeIndex < 0) return;

    const neighbors = [filteredDocs[activeIndex - 1], filteredDocs[activeIndex + 1]].filter(
      (doc): doc is SpecDoc => Boolean(doc),
    );

    for (const doc of neighbors) {
      prefetchDoc(doc);
    }
  }, [activeDoc, filteredDocs, prefetchDoc]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }

    const mediaQuery = window.matchMedia(DESKTOP_SPEC_MEDIA_QUERY);
    const updateMatch = () => {
      setIsDesktop(mediaQuery.matches);
    };

    updateMatch();

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", updateMatch);
    } else {
      mediaQuery.addListener(updateMatch);
    }

    return () => {
      if (typeof mediaQuery.removeEventListener === "function") {
        mediaQuery.removeEventListener("change", updateMatch);
      } else {
        mediaQuery.removeListener(updateMatch);
      }
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      applyViewerUrlState(readViewerUrlState());
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [applyViewerUrlState]);

  useEffect(() => {
    const nextUrl = buildViewerRelativeUrl({
      category: activeCategory,
      docSlug: activeDoc?.slug ?? null,
      fragment: activeDoc ? requestedFragment ?? currentSectionFragment ?? null : null,
      query: searchQuery,
    });

    if (suppressUrlSyncRef.current) {
      suppressUrlSyncRef.current = false;
      return;
    }

    if (nextUrl === currentBrowserRelativeUrl()) {
      return;
    }

    const method = historyModeRef.current === "push"
      ? window.history.pushState.bind(window.history)
      : window.history.replaceState.bind(window.history);

    method(window.history.state, "", nextUrl);
    historyModeRef.current = "replace";
  }, [activeCategory, activeDoc, currentSectionFragment, requestedFragment, searchQuery]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTextInputLike(document.activeElement)) return;
      if (event.key === "Escape" && activeDoc) {
        closeDoc("push");
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [activeDoc, closeDoc]);

  const handleSearchChange = useCallback((query: string) => {
    historyModeRef.current = "replace";
    setSearchQuery(query);
  }, []);

  const handleCategoryChange = useCallback((category: SpecCategory | "All") => {
    historyModeRef.current = "replace";
    setActiveCategory(category);
  }, []);

  const handleSectionChange = useCallback((sectionId: string | null) => {
    setCurrentSectionFragment(sectionId);
  }, []);

  const visibleDocCount = filteredDocs.length;
  const activeDocIndex = activeDoc
    ? filteredDocs.findIndex((doc) => doc.slug === activeDoc.slug)
    : -1;
  const selectionValue = activeDoc
    ? activeDocIndex >= 0
      ? `${activeDocIndex + 1}/${visibleDocCount}`
      : "Pinned"
    : "None";

  // A short fade between panels; none at all when motion is reduced.
  const panelMotion = prefersReducedMotion
    ? { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 1 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0 },
        transition: PANEL_TRANSITION,
      };

  return (
    <div id="spec-explorer-workspace" data-scaffold-slot="workspace" className="fig">
      <header className={s.head}>
        <div>
          <p className="micro">Reader</p>
          <p className={s.headLead}>Search by title or topic; open a document to read it here.</p>
        </div>
        <ul className={s.status} aria-label="Reader status">
          <StatusPill label="Visible" value={`${visibleDocCount}/${specDocs.length}`} />
          <StatusPill label="Categories" value={String(specCategories.length)} />
          <StatusPill label="Selection" value={selectionValue} />
        </ul>
      </header>

      {isDesktop ? (
        <section id="spec-desktop-shell" className={s.desktop}>
          <aside id="spec-desktop-index" className={s.index}>
            <Sidebar
              variant="desktop"
              activeCategory={activeCategory}
              setActiveCategory={handleCategoryChange}
              searchQuery={searchQuery}
              setSearchQuery={handleSearchChange}
              groupedDocs={groupedDocs}
              activeDoc={activeDoc}
              onSelect={openDoc}
              onPrefetch={prefetchDoc}
            />
          </aside>

          <section id="spec-desktop-reader" data-spec-reader-scroll="true" className={s.reader}>
            <AnimatePresence mode="wait">
              {activeDoc ? (
                <motion.article key={activeDoc.slug} {...panelMotion} className={s.article}>
                  <DocHeader doc={activeDoc} />
                  <DocContent
                    doc={activeDoc}
                    source={source}
                    loading={loading}
                    error={error}
                    requestedFragment={requestedFragment}
                    onConsumeRequestedFragment={() => setRequestedFragment(null)}
                    onActiveSectionChange={handleSectionChange}
                    onOpenDoc={openDoc}
                  />
                </motion.article>
              ) : (
                <motion.div
                  id="spec-desktop-empty-state"
                  key="desktop-empty"
                  {...panelMotion}
                  className={s.empty}
                >
                  <div className={s.emptyBody}>
                    <p className="micro">No document open</p>
                    <h2 className={s.emptyTitle}>Choose a document from the list.</h2>
                    <p className={s.emptyText}>
                      It opens here, with its sections listed beside it. Press <kbd>/</kbd> to search
                      the titles and descriptions.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </section>
      ) : (
        <section id="spec-mobile-shell" className={s.mobile}>
          <AnimatePresence mode="wait">
            {activeDoc ? (
              <motion.div
                id="spec-mobile-reader"
                key={`mobile-${activeDoc.slug}`}
                {...panelMotion}
                className={s.mobileReader}
              >
                <button type="button" onClick={() => closeDoc("push")} className="btn sm ghost">
                  <ArrowLeft aria-hidden="true" />
                  Back to Documents
                </button>
                <article>
                  <DocHeader doc={activeDoc} />
                  <DocContent
                    doc={activeDoc}
                    source={source}
                    loading={loading}
                    error={error}
                    requestedFragment={requestedFragment}
                    onConsumeRequestedFragment={() => setRequestedFragment(null)}
                    onActiveSectionChange={handleSectionChange}
                    onOpenDoc={openDoc}
                  />
                </article>
              </motion.div>
            ) : (
              <motion.div id="spec-mobile-index" key="mobile-index" {...panelMotion}>
                <Sidebar
                  variant="mobile"
                  activeCategory={activeCategory}
                  setActiveCategory={handleCategoryChange}
                  searchQuery={searchQuery}
                  setSearchQuery={handleSearchChange}
                  groupedDocs={groupedDocs}
                  activeDoc={activeDoc}
                  onSelect={openDoc}
                  onPrefetch={prefetchDoc}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}
    </div>
  );
}

function Sidebar({
  variant,
  activeCategory,
  setActiveCategory,
  searchQuery,
  setSearchQuery,
  groupedDocs,
  activeDoc,
  onSelect,
  onPrefetch,
}: {
  variant: "desktop" | "mobile";
  activeCategory: SpecCategory | "All";
  setActiveCategory: (category: SpecCategory | "All") => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  groupedDocs: GroupedDocs;
  activeDoc: SpecDoc | null;
  onSelect: (doc: SpecDoc) => void;
  onPrefetch: (doc: SpecDoc) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  const sidebarItems = useMemo<SidebarItem[]>(() => {
    const items: SidebarItem[] = [];

    for (const category of specCategories) {
      const docs = groupedDocs[category];
      if (!docs || docs.length === 0) continue;

      items.push({ id: `heading-${category}`, type: "heading", category });
      for (const doc of docs) {
        items.push({ id: doc.slug, type: "doc", category, doc });
      }
    }

    return items;
  }, [groupedDocs]);

  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: sidebarItems.length,
    getScrollElement: () => listRef.current,
    estimateSize: (index) => (sidebarItems[index]?.type === "heading" ? 36 : 72),
    overscan: 8,
  });

  useEffect(() => {
    rowVirtualizer.measure();
  }, [rowVirtualizer, sidebarItems.length]);

  const visibleDocCount = useMemo(
    () => Object.values(groupedDocs).reduce((total, docs) => total + (docs?.length ?? 0), 0),
    [groupedDocs],
  );

  return (
    <div className={s.sidebar}>
      <div>
        <SpecSearch value={searchQuery} onChange={setSearchQuery} />
        <p className={s.count}>
          Showing <b>{visibleDocCount}</b> of {specDocs.length} documents
        </p>
      </div>

      <div className={cn("seg", s.filters)} role="group" aria-label="Filter by group">
        <CategoryTab
          label="All"
          active={activeCategory === "All"}
          onClick={() => setActiveCategory("All")}
          count={specDocs.length}
        />
        {specCategories.map((category) => (
          <CategoryTab
            key={category}
            label={category}
            active={activeCategory === category}
            onClick={() => setActiveCategory(category)}
            count={CATEGORY_COUNTS[category]}
          />
        ))}
      </div>

      {sidebarItems.length > 0 ? (
        <div ref={listRef} className={cn(s.list, variant === "mobile" && s.listMobile)}>
          <div className={s.listInner} style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {rowVirtualizer.getVirtualItems().map((virtualItem) => {
              const item = sidebarItems[virtualItem.index];
              if (!item) return null;

              return (
                <div
                  key={item.id}
                  ref={rowVirtualizer.measureElement}
                  data-index={virtualItem.index}
                  className={s.row}
                  style={{ transform: `translateY(${virtualItem.start}px)` }}
                >
                  {item.type === "heading" ? (
                    <CategoryHeading category={item.category} count={groupedDocs[item.category]?.length ?? 0} />
                  ) : (
                    <DocListItem
                      doc={item.doc}
                      active={activeDoc?.slug === item.doc.slug}
                      onSelect={onSelect}
                      onPrefetch={onPrefetch}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <p className={s.none}>
          <b>No documents match this filter.</b>
          <span>Try another group or search term.</span>
        </p>
      )}
    </div>
  );
}

function CategoryHeading({ category, count }: { category: SpecCategory; count: number }) {
  return (
    <p className={s.group}>
      {category}
      <span>{count}</span>
    </p>
  );
}

function DocListItem({
  doc,
  active,
  onSelect,
  onPrefetch,
}: {
  doc: SpecDoc;
  active: boolean;
  onSelect: (doc: SpecDoc) => void;
  onPrefetch: (doc: SpecDoc) => void;
}) {
  return (
    <div className={s.item}>
      <button
        type="button"
        data-spec-doc-item={doc.slug}
        aria-pressed={active}
        onClick={() => onSelect(doc)}
        onMouseEnter={() => onPrefetch(doc)}
        onFocus={() => onPrefetch(doc)}
        className={s.doc}
      >
        <span className={s.itemNum} aria-hidden="true">
          {pad2(doc.order)}
        </span>
        <span className={s.itemTitle}>{doc.title}</span>
        <span className={s.itemDesc}>{doc.description}</span>
      </button>
    </div>
  );
}

function CategoryTab({
  label,
  active,
  onClick,
  count,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  count: number;
}) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}>
      {label}
      <span>{count}</span>
    </button>
  );
}

function DocHeader({ doc }: { doc: SpecDoc }) {
  return (
    <header className={s.docHead}>
      <div className={s.docMeta}>
        <span className={cn("micro", s.docCat)}>{doc.category}</span>
        <span className={s.docSource}>{doc.source}</span>
        <span className={s.docLinks}>
          <a
            className="txt"
            href={`${synced.repository}/blob/${synced.commit}/${doc.source}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            View on GitHub
            <ArrowUpRight aria-hidden="true" />
          </a>
          <a className="txt" href={`/spec-docs/${doc.filename}`} target="_blank" rel="noopener noreferrer">
            Raw Markdown
            <ArrowUpRight aria-hidden="true" />
          </a>
        </span>
      </div>

      <h1 className={s.title}>{doc.title}</h1>
      <p className={s.lede}>{doc.description}</p>
    </header>
  );
}

function DocContent({
  doc,
  source,
  loading,
  error,
  requestedFragment,
  onConsumeRequestedFragment,
  onActiveSectionChange,
  onOpenDoc,
}: {
  doc: SpecDoc;
  source: string;
  loading: boolean;
  error: string | null;
  requestedFragment: string | null;
  onConsumeRequestedFragment: () => void;
  onActiveSectionChange: (sectionId: string | null) => void;
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const contentRef = useRef<HTMLDivElement>(null);
  const parsed = useMemo(() => (source ? parseSpecDoc(source) : null), [source]);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [readerProgress, setReaderProgress] = useState(0);
  /** The document the reader last put at its top; after that only a requested anchor moves it. */
  const placedDocRef = useRef<string | null>(null);
  const findContentAnchor = useCallback((anchorId: string) => {
    if (!contentRef.current) return null;

    return Array.from(contentRef.current.querySelectorAll<HTMLElement>("[id]")).find(
      (node) => node.id === anchorId,
    ) ?? null;
  }, []);
  const currentSection =
    parsed?.sections.some((section) => section.id === activeSection)
      ? activeSection
      : parsed?.sections[0]?.id ?? null;

  useEffect(() => {
    if (!contentRef.current || !parsed?.sections.length) return;

    const scrollHost = contentRef.current.closest<HTMLElement>("[data-spec-reader-scroll]");
    const pendingSectionAnchor = requestedFragment?.replace(/^#/, "") ?? null;
    const nodes = parsed.sections
      .map(
        (section) =>
          contentRef.current?.querySelector<HTMLElement>(`[data-spec-section="${section.id}"]`) ?? null,
      )
      .filter((node): node is HTMLElement => Boolean(node));

    if (!nodes.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (pendingSectionAnchor && parsed.sections.some((section) => section.id === pendingSectionAnchor)) {
          setActiveSection((previous) =>
            previous === pendingSectionAnchor ? previous : pendingSectionAnchor,
          );
          return;
        }

        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visible[0]) {
          setActiveSection(visible[0].target.id);
        }
      },
      {
        root: scrollHost ?? null,
        rootMargin: "-16% 0px -62% 0px",
        // Any overlap with the band counts: a section taller than about five bands never covers
        // 15% of its own area inside it, so a ratio threshold would never mark it current.
        threshold: 0,
      },
    );

    for (const node of nodes) {
      observer.observe(node);
    }

    return () => observer.disconnect();
  }, [doc.slug, parsed, requestedFragment]);

  useEffect(() => {
    if (loading || !parsed) return;

    const scrollHost = contentRef.current?.closest<HTMLElement>("[data-spec-reader-scroll]");
    const anchorId = requestedFragment?.replace(/^#/, "") ?? null;
    const isTrackedSectionAnchor =
      Boolean(anchorId) && parsed.sections.some((section) => section.id === anchorId);
    // This effect re-runs whenever the viewer re-renders (a search keystroke, a category, a rail
    // jump, a consumed anchor). Only a newly opened document goes back to its top; otherwise the
    // reader keeps its place.
    if (!anchorId && placedDocRef.current === doc.slug) return;

    const rafId = window.requestAnimationFrame(() => {
      placedDocRef.current = doc.slug;
      if (anchorId) {
        if (isTrackedSectionAnchor) {
          setActiveSection(anchorId);
        }
        findContentAnchor(anchorId)?.scrollIntoView({
          // Deep links and back/forward restoration should land deterministically.
          behavior: "auto",
          block: "start",
        });
        if (!isTrackedSectionAnchor) {
          onConsumeRequestedFragment();
        }
        return;
      }

      if (scrollHost) {
        scrollHost.scrollTo({ top: 0, behavior: "auto" });
        return;
      }

      contentRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [
    doc.slug,
    loading,
    parsed,
    requestedFragment,
    prefersReducedMotion,
    onConsumeRequestedFragment,
    findContentAnchor,
  ]);

  useEffect(() => {
    const anchorId = requestedFragment?.replace(/^#/, "") ?? null;
    if (!anchorId || !parsed?.sections.some((section) => section.id === anchorId)) {
      return;
    }

    if (currentSection !== anchorId) {
      return;
    }

    onConsumeRequestedFragment();
  }, [currentSection, onConsumeRequestedFragment, parsed, requestedFragment]);

  useEffect(() => {
    if (!contentRef.current) return;

    const scrollHost = contentRef.current.closest<HTMLElement>("[data-spec-reader-scroll]");

    let rafId = 0;

    const computeProgress = () => {
      if (!contentRef.current) return;

      const contentRect = contentRef.current.getBoundingClientRect();
      const hostRect = scrollHost
        ? scrollHost.getBoundingClientRect()
        : ({ top: 0, height: window.innerHeight } as Pick<DOMRect, "top" | "height">);
      const totalDistance = Math.max(contentRect.height - hostRect.height * 0.4, 1);
      const traversedDistance = hostRect.top - contentRect.top + hostRect.height * 0.25;
      const nextProgress = Math.max(0, Math.min(1, traversedDistance / totalDistance));

      setReaderProgress((previous) =>
        Math.abs(previous - nextProgress) > 0.004 ? nextProgress : previous,
      );
    };

    const scheduleProgressMeasure = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(computeProgress);
    };

    scheduleProgressMeasure();
    if (scrollHost) {
      scrollHost.addEventListener("scroll", scheduleProgressMeasure, { passive: true });
    } else {
      window.addEventListener("scroll", scheduleProgressMeasure, { passive: true });
    }
    window.addEventListener("resize", scheduleProgressMeasure);

    return () => {
      if (scrollHost) {
        scrollHost.removeEventListener("scroll", scheduleProgressMeasure);
      } else {
        window.removeEventListener("scroll", scheduleProgressMeasure);
      }
      window.removeEventListener("resize", scheduleProgressMeasure);
      window.cancelAnimationFrame(rafId);
    };
  }, [doc.slug, parsed]);

  const scrollToSection = useCallback(
    (sectionId: string) => {
      onActiveSectionChange(sectionId);
      findContentAnchor(sectionId)?.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    },
    [findContentAnchor, onActiveSectionChange, prefersReducedMotion],
  );

  if (loading) {
    return (
      <div className={s.loading} role="status">
        <Loader2 className="motion-safe:animate-spin" aria-hidden="true" />
        <span className="micro">Loading the document</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className={s.error} role="alert">
        <AlertCircle aria-hidden="true" />
        <p>{error}</p>
      </div>
    );
  }

  if (!parsed) {
    return null;
  }

  return (
    <div
      ref={contentRef}
      data-spec-doc-body="true"
      data-spec-current-section={currentSection ?? ""}
      className={s.body}
    >
      <ReaderOverview
        parsed={parsed}
        activeSection={currentSection}
        readerProgress={readerProgress}
        onScrollToSection={scrollToSection}
      />

      <div className={s.columns}>
        <div className={s.flow}>
          {parsed.leadQuote ? <LeadQuoteCard quote={parsed.leadQuote} onOpenDoc={onOpenDoc} /> : null}
          {parsed.preamble.length > 0 ? (
            <PreludeCard blocks={parsed.preamble} onOpenDoc={onOpenDoc} />
          ) : null}

          {parsed.sections.map((section, index) => (
            <DocSectionCard
              key={section.id}
              section={section}
              index={index}
              onOpenDoc={onOpenDoc}
            />
          ))}
        </div>

        <aside className={s.aside}>
          <div className={s.railWrap}>
            <SectionRail
              sections={parsed.sections}
              activeSection={currentSection}
              readerProgress={readerProgress}
              onScrollToSection={scrollToSection}
            />
            <ReaderSignalsCard stats={parsed.stats} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function ReaderOverview({
  parsed,
  activeSection,
  readerProgress,
  onScrollToSection,
}: {
  parsed: ParsedSpecDoc;
  activeSection: string | null;
  readerProgress: number;
  onScrollToSection: (sectionId: string) => void;
}) {
  const progressLabel = `${Math.round(readerProgress * 100)}%`;

  return (
    <div className={s.overview}>
      <div className={s.metrics}>
        <dl className={s.metricsGrid}>
          <MetricCard label="Sections" value={String(parsed.stats.sectionCount)} />
          <MetricCard label="Read time" value={`${parsed.stats.readMinutes} min`} />
          <MetricCard label="Code blocks" value={String(parsed.stats.codeBlocks)} />
          <div className={s.live} data-spec-reader-progress="true">
            <dt>Progress</dt>
            <dd>{progressLabel}</dd>
          </div>
        </dl>
        <span className={s.meter} aria-hidden="true">
          <i style={{ transform: `scaleX(${readerProgress})` }} />
        </span>
      </div>

      {parsed.sections.length > 0 ? (
        <nav className={s.jump} aria-label="Sections of this document">
          {parsed.sections.map((section, index) => (
            <button
              key={section.id}
              type="button"
              style={toneStyle(index)}
              title={section.label}
              aria-current={activeSection === section.id ? "location" : undefined}
              onClick={() => onScrollToSection(section.id)}
            >
              <span aria-hidden="true">{pad2(index + 1)}</span>
              <b>{navLabel(section, index)}</b>
            </button>
          ))}
        </nav>
      ) : null}
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function LeadQuoteCard({
  quote,
  onOpenDoc,
}: {
  quote: Extract<MarkdownToken, { type: "blockquote" }>;
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void;
}) {
  return (
    <aside className={s.lead}>
      <p className={s.label}>Start here</p>
      <div className={s.text}>{renderBlockTokens(getBlockTokens(quote), onOpenDoc)}</div>
    </aside>
  );
}

function PreludeCard({
  blocks,
  onOpenDoc,
}: {
  blocks: MarkdownToken[];
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void;
}) {
  return (
    <div className={s.intro}>
      <p className={s.label}>Introduction</p>
      <div className={s.text}>{renderBlockTokens(blocks, onOpenDoc)}</div>
    </div>
  );
}

function DocSectionCard({
  section,
  index,
  onOpenDoc,
}: {
  section: ParsedDocSection;
  index: number;
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void;
}) {
  const kind = sectionKind(section.title);

  return (
    <section id={section.id} data-spec-section={section.id} className={s.section} style={toneStyle(index)}>
      <div className={s.sectionHead}>
        <p className={s.label}>Section {pad2(index + 1)}</p>
        {kind !== "default" ? <span className="chip">{kind.replace("-", " ")}</span> : null}
      </div>
      <h2 className={s.sectionTitle}>
        {section.titleTokens.length > 0 ? renderInlineTokens(section.titleTokens, onOpenDoc) : section.title}
      </h2>

      <div className={cn(s.text, s.sectionBody)}>
        <SectionBody section={section} onOpenDoc={onOpenDoc} />
      </div>
    </section>
  );
}

function SectionBody({
  section,
  onOpenDoc,
}: {
  section: ParsedDocSection;
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void;
}) {
  const kind = sectionKind(section.title);
  const listIndex = section.blocks.findIndex((token) => token.type === "list");
  const listToken = listIndex >= 0 ? section.blocks[listIndex] : null;
  const beforeBlocks = listIndex >= 0 ? section.blocks.slice(0, listIndex) : section.blocks;
  const afterBlocks = listIndex >= 0 ? section.blocks.slice(listIndex + 1) : [];

  if (kind === "jargon" && listToken?.type === "list") {
    return (
      <>
        {renderBlockTokens(beforeBlocks, onOpenDoc)}
        <JargonAnchorGrid items={(listToken.items as MarkdownListItem[] | undefined) ?? []} />
        {renderBlockTokens(afterBlocks, onOpenDoc)}
      </>
    );
  }

  if (kind === "read-next" && listToken?.type === "list") {
    return (
      <>
        {renderBlockTokens(beforeBlocks, onOpenDoc)}
        <ReadNextGrid
          items={(listToken.items as MarkdownListItem[] | undefined) ?? []}
          onOpenDoc={onOpenDoc}
        />
        {renderBlockTokens(afterBlocks, onOpenDoc)}
      </>
    );
  }

  if (kind === "site-links" && listToken?.type === "list") {
    return (
      <>
        {renderBlockTokens(beforeBlocks, onOpenDoc)}
        <SiteRouteGrid items={(listToken.items as MarkdownListItem[] | undefined) ?? []} />
        {renderBlockTokens(afterBlocks, onOpenDoc)}
      </>
    );
  }

  return <>{renderBlockTokens(section.blocks, onOpenDoc)}</>;
}

function JargonAnchorGrid({ items }: { items: MarkdownListItem[] }) {
  return (
    <dl className={s.terms}>
      {items.map((item, index) => {
        const text = flattenBlockText(item.tokens ?? []);
        const match = text.match(/^`?([^`:]+)`?:\s*(.+)$/);
        const term = match?.[1]?.trim() ?? `Term ${index + 1}`;
        const description = match?.[2]?.trim() ?? text;

        return (
          <div key={`${term}-${index}`}>
            <dt>{term}</dt>
            <dd>{description}</dd>
          </div>
        );
      })}
    </dl>
  );
}

function ReadNextGrid({
  items,
  onOpenDoc,
}: {
  items: MarkdownListItem[];
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void;
}) {
  const docs = items
    .map((item) => {
      const link = findFirstLinkToken(getListItemInlineTokens(item));
      if (!link?.href) return null;
      const doc = resolveSpecDocFromHref(link.href);
      return doc ?? DOC_INDEX_BY_FILENAME.get(link.href.toLowerCase()) ?? null;
    })
    .filter((doc): doc is SpecDoc => Boolean(doc));

  return (
    <div className={s.related}>
      {docs.map((linkedDoc, index) => (
        <button
          key={linkedDoc.slug}
          type="button"
          data-spec-related-doc={linkedDoc.slug}
          onClick={() => onOpenDoc(linkedDoc)}
          className={s.relatedDoc}
          style={toneStyle(index + 1)}
        >
          <span className={s.label}>{linkedDoc.category}</span>
          <span className={s.relatedTitle}>
            {linkedDoc.title}
            <ArrowUpRight aria-hidden="true" />
          </span>
          <span className={s.relatedDesc}>{linkedDoc.description}</span>
          <span className={s.relatedFile}>{linkedDoc.source}</span>
        </button>
      ))}
    </div>
  );
}

function SiteRouteGrid({ items }: { items: MarkdownListItem[] }) {
  return (
    <div className={s.routes}>
      {items.map((item, index) => {
        const rawHref = flattenBlockText(item.tokens ?? []);
        const safeHref = toSafeHref(rawHref);
        const cardClassName = s.route;
        const cardContent = (
          <>
            <b>{formatRouteLabel(rawHref)}</b>
            <code>{rawHref}</code>
            {safeHref ? <ArrowUpRight aria-hidden="true" /> : null}
          </>
        );

        if (!safeHref) {
          return (
            <div key={`${rawHref}-${index}`} className={cardClassName}>
              {cardContent}
            </div>
          );
        }

        if (isInternalHref(safeHref)) {
          return (
            <Link key={`${rawHref}-${index}`} href={safeHref} className={cardClassName}>
              {cardContent}
            </Link>
          );
        }

        return (
          <a
            key={`${rawHref}-${index}`}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className={cardClassName}
          >
            {cardContent}
          </a>
        );
      })}
    </div>
  );
}

function SectionRail({
  sections,
  activeSection,
  readerProgress,
  onScrollToSection,
}: {
  sections: ParsedDocSection[];
  activeSection: string | null;
  readerProgress: number;
  onScrollToSection: (sectionId: string) => void;
}) {
  const progressLabel = `${Math.round(readerProgress * 100)}%`;

  return (
    <nav className={s.rail} aria-label="On this page">
      <div className={s.railHead}>
        <p className={s.label}>On this page</p>
        <span data-spec-progress-label="true" className={s.railPct}>
          {progressLabel}
        </span>
      </div>

      <div className={s.track} aria-hidden="true">
        <div
          data-spec-progress-bar="true"
          className={s.fill}
          style={{ transform: `scaleX(${Math.max(readerProgress, 0.04)})` }}
        />
      </div>

      <div className={s.railList}>
        {sections.map((section, index) => {
          const active = activeSection === section.id;
          return (
            <button
              key={section.id}
              type="button"
              data-spec-rail-item={section.id}
              data-spec-rail-active={active ? "true" : "false"}
              aria-pressed={active}
              onClick={() => onScrollToSection(section.id)}
              className={s.railItem}
              style={toneStyle(index)}
            >
              <span className={s.railNum} aria-hidden="true">
                {pad2(index + 1)}
              </span>
              <span className={s.railText} title={section.label}>
                {navLabel(section, index)}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function ReaderSignalsCard({ stats }: { stats: ParsedSpecDoc["stats"] }) {
  const rows: Array<[string, number]> = [
    ["Words", stats.wordCount],
    ["Code blocks", stats.codeBlocks],
    ["Tables", stats.tableCount],
    ["Links", stats.linkCount],
  ];
  return (
    <div className={s.counts}>
      <p className={s.label}>Counts</p>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value.toLocaleString("en-US")}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function renderBlockTokens(
  blocks: MarkdownToken[],
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void,
): ReactNode[] {
  return blocks.flatMap((token, index) => {
    const key = `${token.type}-${index}`;

    switch (token.type) {
      case "paragraph":
      case "text":
        return [<p key={key}>{renderInlineTokens(getInlineTokens(token), onOpenDoc)}</p>];
      case "heading": {
        const headingId = HEADING_IDS.get(token) ?? slugifyHeading(token.text);
        const depth = Math.min(token.depth ?? 3, 4);
        if (depth <= 2) return [];

        const Tag = depth === 3 ? "h3" : "h4";
        return [
          <Tag key={key} id={headingId}>
            {renderInlineTokens(getInlineTokens(token), onOpenDoc)}
          </Tag>,
        ];
      }
      case "blockquote":
        return [<InlineCallout key={key} blocks={getBlockTokens(token)} onOpenDoc={onOpenDoc} />];
      case "code":
        return [<SpecCodeBlock key={key} code={token.text ?? ""} language={token.lang || "text"} />];
      case "list":
        return [
          <ListBlock
            key={key}
            ordered={Boolean(token.ordered)}
            items={(token.items as MarkdownListItem[] | undefined) ?? []}
            onOpenDoc={onOpenDoc}
          />,
        ];
      case "table":
        return [
          <SpecTable
            key={key}
            table={token as Extract<MarkdownToken, { type: "table" }>}
            onOpenDoc={onOpenDoc}
          />,
        ];
      case "hr":
        return [<hr key={key} className={s.rule} />];
      default:
        return [];
    }
  });
}

function renderInlineTokens(
  tokens: MarkdownInlineToken[],
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void,
): ReactNode[] {
  return tokens.map((token, index) => {
    const key = `${token.type}-${index}-${token.raw ?? token.text ?? ""}`;

    switch (token.type) {
      case "strong":
        return <strong key={key}>{renderInlineTokens(token.tokens ?? [], onOpenDoc)}</strong>;
      case "em":
        return <em key={key}>{renderInlineTokens(token.tokens ?? [], onOpenDoc)}</em>;
      case "codespan":
        return <code key={key}>{token.text}</code>;
      case "link":
        return (
          <DocInlineLink key={key} href={token.href ?? ""} title={token.title ?? undefined} onOpenDoc={onOpenDoc}>
            {renderInlineTokens(token.tokens ?? [], onOpenDoc)}
          </DocInlineLink>
        );
      case "br":
        return <br key={key} />;
      case "escape":
      case "text":
      default:
        return <Fragment key={key}>{token.text ?? token.raw ?? ""}</Fragment>;
    }
  });
}

function DocInlineLink({
  href,
  title,
  children,
  onOpenDoc,
}: {
  href: string;
  title?: string;
  children: ReactNode;
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void;
}) {
  const targetDoc = resolveSpecDocFromHref(href);
  const fragment = extractFragmentId(href);
  const normalizedHref = targetDoc
    ? toSpecExplorerHref(href)
    : toSafeHref(href);
  const isExternal = typeof normalizedHref === "string" && /^(?:https?:)?\/\//i.test(normalizedHref);

  const handleClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (!targetDoc) return;
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      event.preventDefault();
      onOpenDoc(targetDoc, fragment);
    },
    [fragment, onOpenDoc, targetDoc],
  );

  if (!normalizedHref) {
    return <span title={title}>{children}</span>;
  }

  return (
    <a
      href={normalizedHref}
      title={title}
      onClick={handleClick}
      data-spec-inline-doc-link={targetDoc?.slug ?? undefined}
      target={isExternal ? "_blank" : undefined}
      rel={isExternal ? "noopener noreferrer" : undefined}
      className="txt"
    >
      {children}
    </a>
  );
}

function InlineCallout({
  blocks,
  onOpenDoc,
}: {
  blocks: MarkdownToken[];
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void;
}) {
  return <blockquote className={s.callout}>{renderBlockTokens(blocks, onOpenDoc)}</blockquote>;
}

function ListBlock({
  ordered,
  items,
  onOpenDoc,
}: {
  ordered: boolean;
  items: MarkdownListItem[];
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void;
}) {
  const List = ordered ? "ol" : "ul";
  return (
    <List className={s.list}>
      {items.map((item, index) => (
        <li key={`${item.text ?? index}-${index}`}>
          {(item.tokens ?? []).map((token, tokenIndex) => {
            if (token.type === "paragraph" || token.type === "text") {
              return (
                <p key={`${token.type}-${tokenIndex}`}>
                  {renderInlineTokens(getInlineTokens(token), onOpenDoc)}
                </p>
              );
            }

            return <Fragment key={`${token.type}-${tokenIndex}`}>{renderBlockTokens([token], onOpenDoc)}</Fragment>;
          })}
        </li>
      ))}
    </List>
  );
}

function SpecCodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeoutId = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timeoutId);
  }, [copied]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }, [code]);

  const label = language === "text" ? "Text" : language.toUpperCase();

  return (
    <div className={cn("well", s.code)}>
      <div className="well-head">
        <span className={s.lang}>{label}</span>
        <button type="button" onClick={() => void handleCopy()} className="copy">
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre>
        <code>{code.replace(/\n$/, "")}</code>
      </pre>
    </div>
  );
}

function SpecTable({
  table,
  onOpenDoc,
}: {
  table: Extract<MarkdownToken, { type: "table" }>;
  onOpenDoc: (doc: SpecDoc, fragment?: string | null) => void;
}) {
  const header = (table.header as MarkdownTableCell[] | undefined) ?? [];
  const rows = (table.rows as MarkdownTableCell[][] | undefined) ?? [];
  // GFM's column alignment (`---:`), so columns of numbers line up.
  const align = (Array.isArray(table.align) ? table.align : []) as Array<"left" | "right" | "center" | null>;
  const cellAlign = (index: number) => (align[index] ? { textAlign: align[index] } : undefined);

  return (
    <div className={s.table}>
      <div className={s.tableHead}>
        <span>Table</span>
        <span>
          {rows.length} {rows.length === 1 ? "row" : "rows"}
        </span>
      </div>
      <div className={s.tableScroll}>
        <table>
          <thead>
            <tr>
              {header.map((cell, index) => (
                <th key={`header-${index}`} style={cellAlign(index)}>
                  {renderInlineTokens(cell.tokens ?? [], onOpenDoc)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={`row-${rowIndex}`}>
                {row.map((cell, cellIndex) => (
                  <td key={`cell-${rowIndex}-${cellIndex}`} style={cellAlign(cellIndex)}>
                    {renderInlineTokens(cell.tokens ?? [], onOpenDoc)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusPill({ label, value }: { label: string; value: string }) {
  return (
    <li className="chip">
      <span>{label}</span>
      <b>{value}</b>
    </li>
  );
}
