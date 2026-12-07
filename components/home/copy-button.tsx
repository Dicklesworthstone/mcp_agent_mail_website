"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Copies a command to the clipboard and says so for two seconds. */
export default function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          setDone(false);
        }
      }}
      aria-label={done ? "Copied" : `${label}: ${text}`}
    >
      {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      {done ? "Copied" : label}
    </button>
  );
}
