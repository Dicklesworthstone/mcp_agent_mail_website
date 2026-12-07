"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Search, X } from "lucide-react";
import { isTextInputLike } from "@/lib/utils";
import s from "./glossary.module.css";

interface ChapterChoice {
  id: string;
  label: string;
  colour: string;
}

/**
 * The glossary's search box and chapter filter. The terms themselves are server-rendered (every
 * definition is in the HTML); this only hides the ones that don't match, and keeps the query in
 * the address (?q=, ?chapter=) so a filtered view can be shared.
 */
export default function GlossaryFilter({ total, chapters }: { total: number; chapters: ChapterChoice[] }) {
  const [query, setQuery] = useState("");
  const [chapter, setChapter] = useState<string | null>(null);
  const [shown, setShown] = useState(total);
  const input = useRef<HTMLInputElement>(null);
  const ready = useRef(false);

  // Start from the address, once.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q") ?? "";
    const ch = params.get("chapter");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only readable after hydration
    if (q) setQuery(q);
    if (ch && chapters.some((c) => c.id === ch)) setChapter(ch);
  }, [chapters]);

  // Apply the filter to the server-rendered list.
  useEffect(() => {
    const needle = query.trim().toLowerCase();
    const list = document.getElementById("glossary-terms");
    if (!list) return;
    let count = 0;
    for (const entry of list.querySelectorAll<HTMLElement>("[data-glossary-entry]")) {
      const match =
        (!chapter || entry.dataset.chapter === chapter) && (!needle || (entry.dataset.search ?? "").includes(needle));
      entry.hidden = !match;
      if (match) count += 1;
    }
    for (const group of list.querySelectorAll<HTMLElement>("[data-glossary-letter]")) {
      group.hidden = !group.querySelector("[data-glossary-entry]:not([hidden])");
    }
    const empty = document.getElementById("glossary-empty");
    if (empty) empty.hidden = count > 0;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the count is read back from the DOM it just filtered
    setShown(count);

    // The first pass runs before the address has been read back into state: leave it alone.
    if (!ready.current) {
      ready.current = true;
      return;
    }
    const url = new URL(window.location.href);
    if (needle) url.searchParams.set("q", query.trim());
    else url.searchParams.delete("q");
    if (chapter) url.searchParams.set("chapter", chapter);
    else url.searchParams.delete("chapter");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [query, chapter]);

  // "/" jumps to the search box from anywhere on the page; Escape clears it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !isTextInputLike(document.activeElement)) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className={s.filter} role="search">
      <label className={s.search}>
        <Search aria-hidden="true" />
        <input
          ref={input}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setQuery("");
              e.currentTarget.blur();
            }
          }}
          placeholder="Search the glossary"
          aria-label="Search the glossary"
          aria-controls="glossary-terms"
          autoComplete="off"
          spellCheck={false}
        />
        {query ? (
          <button type="button" className={s.clear} onClick={() => setQuery("")} aria-label="Clear the search">
            <X aria-hidden="true" />
          </button>
        ) : (
          <kbd aria-hidden="true">/</kbd>
        )}
      </label>
      <div className={`seg ${s.chapters}`} role="group" aria-label="Show the terms of one chapter">
        <button type="button" aria-pressed={chapter === null} onClick={() => setChapter(null)}>
          All
        </button>
        {chapters.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={chapter === c.id}
            onClick={() => setChapter(chapter === c.id ? null : c.id)}
            style={{ "--chapter": c.colour } as CSSProperties}
          >
            {c.label}
          </button>
        ))}
      </div>
      <p className={s.count} aria-live="polite" data-glossary-count={shown}>
        <b className="num">{shown}</b> of {total} terms
      </p>
    </div>
  );
}
