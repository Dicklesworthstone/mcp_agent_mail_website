"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import ErrorBoundary from "@/components/error-boundary";

/** The page the browser loaded this document at, and whether a client navigation has left it since. */
let firstPath: string | null = null;
let leftFirstPage = false;

/**
 * The page's few behaviours, all on observers rather than scroll handlers:
 * - a chapter's own page opens at its chapter on a fresh visit, while a reload or a history visit
 *   keeps the place the browser restores;
 * - chapter links stay in the page on the tour and point at the home page elsewhere;
 * - `.reveal` blocks rise into place the first time they come into view (the `js` class that
 *   arms them is set by an inline script in the layout, before the first paint);
 * - the header's ground fades in once the page has scrolled;
 * - the header marks the chapter in view;
 * - looping pictures pause while they are off screen;
 * - the phone menu closes when one of its links is followed, on Escape, on a tap outside it and
 *   when the window widens past it;
 * - `#main-content` takes focus when the skip link is followed.
 */
export default function ClientShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    const cleanups: Array<() => void> = [];
    // Tells the layout's inline script the shell is running, so it leaves the motion armed.
    (window as Window & { __amShell?: boolean }).__amShell = true;

    // A chapter's own page (/mail, /atc, …) opens at that chapter, unless the address names a place,
    // or the page was reloaded or reached back through history: then the browser restores the place
    // the reader left, and jumping to the chapter would throw it away. That applies to the document's
    // first page only; later pages are client navigations, whose history Next restores itself.
    const start = document.querySelector<HTMLElement>("main[data-start]")?.dataset.start;
    firstPath ??= pathname;
    if (pathname !== firstPath) leftFirstPage = true;
    const firstPage = !leftFirstPage;
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const restoring = firstPage && (nav?.type === "reload" || nav?.type === "back_forward");
    if (start && !window.location.hash && !restoring) {
      document.getElementById(start)?.scrollIntoView({ block: "start", behavior: "instant" });
    }
    // Chapter links (`data-chapter-link`) stay in the page on a page that holds the tour, and point
    // at the home page anywhere else. Both directions are set on every navigation: the header and
    // footer belong to the layout and outlive client-side page changes.
    const onTour = Boolean(document.querySelector("section.chapter"));
    for (const a of document.querySelectorAll<HTMLAnchorElement>("a[data-chapter-link]")) {
      const id = a.dataset.chapterLink!;
      a.setAttribute("href", onTour ? `#${id}` : `/#${id}`);
    }

    // Scrolled: a sentinel at the top of the page leaves the view once the page has moved.
    const sentinel = document.createElement("div");
    sentinel.setAttribute("aria-hidden", "true");
    sentinel.style.cssText = "position:absolute;top:0;left:0;width:1px;height:24px;pointer-events:none";
    document.body.prepend(sentinel);
    const top = new IntersectionObserver(([e]) => root.classList.toggle("scrolled", !e.isIntersecting));
    top.observe(sentinel);
    cleanups.push(() => {
      top.disconnect();
      sentinel.remove();
    });

    // Reveal: each block once, then let go of it.
    const blocks = [...document.querySelectorAll<HTMLElement>(".reveal:not(.seen)")];
    if (blocks.length) {
      const reveal = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            e.target.classList.add("seen");
            reveal.unobserve(e.target);
          }
        },
        { rootMargin: "0px 0px -6% 0px", threshold: 0.02 },
      );
      blocks.forEach((b) => reveal.observe(b));
      cleanups.push(() => reveal.disconnect());
    }

    // The chapter in view: the one crossing a line a third of the way down the window.
    const links = [...document.querySelectorAll<HTMLAnchorElement>(".chapters a[data-chapter]")];
    const sections = [...document.querySelectorAll<HTMLElement>("section.chapter[id]")];
    if (links.length && sections.length) {
      const spy = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            const id = e.target.id;
            for (const a of links) {
              if (a.dataset.chapter === id) a.setAttribute("aria-current", "true");
              else a.removeAttribute("aria-current");
            }
          }
        },
        { rootMargin: "-33% 0px -66% 0px" },
      );
      sections.forEach((s) => spy.observe(s));
      cleanups.push(() => spy.disconnect());
      const hero = document.querySelector("#top");
      if (hero) {
        const clear = new IntersectionObserver(([e]) => {
          if (e.isIntersecting) links.forEach((a) => a.removeAttribute("aria-current"));
        });
        clear.observe(hero);
        cleanups.push(() => clear.disconnect());
      }
    }

    // Looping pictures (the hero's swarm, the openers' art, the lab's cards) hold still while they are
    // off screen: `data-offscreen` pauses every CSS animation inside them (globals.css).
    const moving = [...document.querySelectorAll<HTMLElement>(".hero-grid > figure, .opener, #live article")];
    if (moving.length) {
      const still = new IntersectionObserver(
        (entries) => {
          for (const e of entries) e.target.toggleAttribute("data-offscreen", !e.isIntersecting);
        },
        { rootMargin: "100px 0px" },
      );
      moving.forEach((m) => still.observe(m));
      cleanups.push(() => still.disconnect());
    }

    // The phone menu closes once a link inside it is followed, on Escape (focus returns to its
    // button), on a tap anywhere outside it, and when the window widens to where the header shows
    // the chapters itself (globals.css hides the menu from 1080px).
    const menu = document.querySelector<HTMLDetailsElement>("details.menu");
    if (menu) {
      menu.open = false;
      const close = (ev: Event) => {
        if ((ev.target as HTMLElement).closest("a")) menu.open = false;
      };
      const onKey = (ev: KeyboardEvent) => {
        if (ev.key !== "Escape" || !menu.open) return;
        ev.preventDefault();
        menu.open = false;
        menu.querySelector("summary")?.focus();
      };
      const onDown = (ev: PointerEvent) => {
        if (menu.open && !menu.contains(ev.target as Node)) menu.open = false;
      };
      const wide = window.matchMedia("(min-width: 1080px)");
      const onWide = () => {
        if (wide.matches) menu.open = false;
      };
      menu.addEventListener("click", close);
      document.addEventListener("keydown", onKey);
      document.addEventListener("pointerdown", onDown);
      wide.addEventListener("change", onWide);
      cleanups.push(() => {
        menu.removeEventListener("click", close);
        document.removeEventListener("keydown", onKey);
        document.removeEventListener("pointerdown", onDown);
        wide.removeEventListener("change", onWide);
      });
    }

    // The skip link moves focus, not only the scroll position.
    const focusMain = () => {
      if (window.location.hash !== "#main-content") return;
      const main = document.getElementById("main-content");
      if (!main) return;
      if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
    };
    focusMain();
    window.addEventListener("hashchange", focusMain);
    cleanups.push(() => window.removeEventListener("hashchange", focusMain));

    return () => cleanups.forEach((c) => c());
  }, [pathname]);

  return <ErrorBoundary>{children}</ErrorBoundary>;
}
