"use client";

import { useEffect, useRef } from "react";

/**
 * Turns a server-rendered grid of focusable items into one Tab stop: the items inside this
 * component's parent that carry `data-roving` keep a single tabIndex of 0, and the arrow keys,
 * Home and End move focus among them (a roving tabindex). Without it a keyboard user would tab
 * through every item to get past the figure. The items stay server-rendered; this only adjusts
 * their tabIndex after mount and listens for keys on the parent.
 */
export default function RovingFocus() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const root = ref.current?.parentElement;
    if (!root) return;
    const items = [...root.querySelectorAll<HTMLElement>("[data-roving]")];
    if (items.length < 2) return;
    items.forEach((el, i) => (el.tabIndex = i === 0 ? 0 : -1));
    const move = (to: number) => {
      const next = items[(to + items.length) % items.length]!;
      items.forEach((el) => (el.tabIndex = el === next ? 0 : -1));
      next.focus();
    };
    const onKey = (ev: KeyboardEvent) => {
      const at = items.indexOf(ev.target as HTMLElement);
      if (at < 0) return;
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
      if (step) move(at + step);
      else if (ev.key === "Home") move(0);
      else if (ev.key === "End") move(items.length - 1);
      else return;
      ev.preventDefault();
    };
    // A click focuses the clicked item; keep it as the one Tab returns to.
    const onFocus = (ev: FocusEvent) => {
      const at = items.indexOf(ev.target as HTMLElement);
      if (at >= 0) items.forEach((el, i) => (el.tabIndex = i === at ? 0 : -1));
    };
    root.addEventListener("keydown", onKey);
    root.addEventListener("focusin", onFocus);
    return () => {
      root.removeEventListener("keydown", onKey);
      root.removeEventListener("focusin", onFocus);
      items.forEach((el) => (el.tabIndex = 0));
    };
  }, []);
  return <span ref={ref} hidden />;
}
