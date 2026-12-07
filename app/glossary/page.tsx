import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { chapters, glossaryTerms, siteConfig, type GlossaryTerm } from "@/lib/content";
import { facts } from "@/lib/facts";
import GlossaryFilter from "./glossary-filter";
import s from "./glossary.module.css";

const title = "Glossary";
const description = `What ATC, file leases, the pre-commit guard, inbox event cursors, TOON, FrankenSQLite and ${glossaryTerms.length - 6} more MCP Agent Mail terms mean, each in a sentence or two, with the chapter that shows it at work.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/glossary" },
  openGraph: { title: `${title} · ${siteConfig.name}`, description, url: "/glossary" },
  // A page's twitter object replaces the layout's, so it names the large card itself.
  twitter: { card: "summary_large_image", title: `${title} · ${siteConfig.name}`, description },
};

/** The anchor a term is reachable at: /glossary#atc-air-traffic-control. */
function termId(term: string): string {
  return term
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** A definition, with its `backtick` spans set as code. */
function prose(text: string): ReactNode[] {
  return text.split(/(`[^`]+`)/).map((part, i) =>
    part.startsWith("`") && part.endsWith("`") ? (
      <code key={i} className="c">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}

const sorted = [...glossaryTerms].sort((a, b) => a.term.localeCompare(b.term, "en", { sensitivity: "base" }));

function byLetter(terms: GlossaryTerm[]): Array<[string, GlossaryTerm[]]> {
  const groups = new Map<string, GlossaryTerm[]>();
  for (const t of terms) {
    const letter = t.term[0]!.toUpperCase();
    groups.set(letter, [...(groups.get(letter) ?? []), t]);
  }
  return [...groups];
}

function definedTermSetJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "DefinedTermSet",
    name: `${siteConfig.name} glossary`,
    url: `${siteConfig.url}/glossary`,
    hasDefinedTerm: sorted.map((t) => ({
      "@type": "DefinedTerm",
      name: t.term,
      description: t.long.replace(/`/g, ""),
      url: `${siteConfig.url}/glossary#${termId(t.term)}`,
    })),
  };
}

/** Every term the site and the product use, defined in a sentence or two and tied to its chapter. */
export default function GlossaryPage() {
  const chapterOf = new Map(chapters.map((c) => [c.id, c]));
  return (
    <main id="main-content" tabIndex={-1} style={{ "--chapter": "var(--k-teal)" } as CSSProperties}>
      <JsonLd data={definedTermSetJsonLd()} />
      <header className="page-head" id="glossary-hero">
        <div className="wrap">
          <p className="kick">
            <span className="num">{sorted.length}</span>
            <i aria-hidden="true" />
            Glossary
          </p>
          <h1 className="d2">
            Every term, <em className="g">in a sentence or two.</em>
          </h1>
          <p className="lede">
            The words Agent Mail and its coordinating agents use, from <b>acknowledgement</b> to{" "}
            <b>write-behind queue</b>, checked against the v{facts.version} source. Each one links to the chapter that
            shows it at work.
          </p>
        </div>
      </header>

      <div className={`wrap ${s.body}`}>
        <GlossaryFilter total={sorted.length} chapters={chapters.map((c) => ({ id: c.id, label: c.label, colour: c.colour }))} />

        <div id="glossary-terms" className={s.index}>
          {byLetter(sorted).map(([letter, terms]) => (
            <section key={letter} className={s.letter} data-glossary-letter={letter} aria-label={`Terms starting with ${letter}`}>
              <h2 className={s.mark} aria-hidden="true">
                {letter}
              </h2>
              <dl className={s.terms}>
                {terms.map((t) => {
                  const c = chapterOf.get(t.chapter)!;
                  return (
                    <div
                      key={t.term}
                      id={termId(t.term)}
                      className={s.entry}
                      data-glossary-entry=""
                      data-chapter={t.chapter}
                      data-search={`${t.term}\n${t.short}\n${t.long}\n${c.label}`.toLowerCase()}
                      style={{ "--chapter": c.colour } as CSSProperties}
                    >
                      <dt>
                        <a href={`#${termId(t.term)}`} className={s.term}>
                          {t.term}
                        </a>
                        <span className={s.short}>{t.short}</span>
                      </dt>
                      <dd>
                        <p>{prose(t.long)}</p>
                        <a href={`/${t.chapter}`} className={s.chapter}>
                          <span className="joint" aria-hidden="true" />
                          {c.label}
                          <ArrowRight aria-hidden="true" />
                        </a>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ))}
        </div>

        <p id="glossary-empty" className={s.empty} hidden>
          No term matches that. Try a shorter word, or clear the filter.
        </p>
      </div>
    </main>
  );
}
