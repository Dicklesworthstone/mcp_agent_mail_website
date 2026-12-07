"use client";

import { useRef, useEffect, useCallback } from "react";
import { Search, X } from "lucide-react";
import { isTextInputLike } from "@/lib/utils";
import s from "./spec-viewer.module.css";

interface SpecSearchProps {
  value: string;
  onChange: (value: string) => void;
}

export default function SpecSearch({ value, onChange }: SpecSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClear = useCallback(() => {
    onChange("");
    inputRef.current?.focus();
  }, [onChange]);

  useEffect(() => {
    const handleKeyboardShortcut = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.repeat &&
        !event.isComposing &&
        !isTextInputLike(document.activeElement)
      ) {
        event.preventDefault();
        inputRef.current?.focus();
      }

      if (event.key === "Escape" && document.activeElement === inputRef.current) {
        event.preventDefault();
        event.stopPropagation();
        handleClear();
        inputRef.current?.blur();
      }
    };

    document.addEventListener("keydown", handleKeyboardShortcut);
    return () => document.removeEventListener("keydown", handleKeyboardShortcut);
  }, [handleClear]);

  return (
    <div className={s.search}>
      <Search className={s.searchIcon} aria-hidden="true" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search by title or topic"
        aria-label="Search spec documents"
        className={s.searchInput}
      />

      <span className={s.searchEnd}>
        {value ? (
          <button type="button" onClick={handleClear} aria-label="Clear search" className={s.clear}>
            <X aria-hidden="true" />
          </button>
        ) : (
          <kbd className={s.slash} aria-hidden="true">
            /
          </kbd>
        )}
      </span>
    </div>
  );
}
