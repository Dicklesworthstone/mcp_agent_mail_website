"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A card's spoken verdict. Screen readers hear `text` once it has stopped changing for `delay` ms,
 * and only while focus is inside the card, so dragging a slider, playing a timeline or scrolling
 * past cards announces nothing until the reader settles on an answer. `hold` keeps it quiet
 * outright, for example while a timeline plays. The visible verdict carries no live region itself.
 */
export function Say({ text, hold = false, delay = 800 }: { text: string; hold?: boolean; delay?: number }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (hold || !text) return;
    const t = setTimeout(() => {
      const card = ref.current?.closest("article");
      if (card && card.contains(document.activeElement)) setSaid(text);
    }, delay);
    return () => clearTimeout(t);
  }, [text, hold, delay]);
  return (
    <p ref={ref} className="sr" role="status" aria-live="polite" aria-atomic="true">
      {said}
    </p>
  );
}
