"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SearchGroup, SearchKind, SearchResult } from "@/lib/search/results";
import { flatten } from "@/lib/search/results";
import { detailString, SEARCH_EVENT } from "@/lib/site-events";

/**
 * The search box in the navbar, and what it now does.
 *
 * What it used to do: a GET form onto /lessons. The placeholder said "search
 * lessons, paths, badges" - in English, on a French site - and two of those
 * three were a promise it could not keep, because submitting it landed on the
 * lesson catalogue with ?q= and nothing else was ever consulted.
 *
 * It now queries paths, lessons and the reader's own notes as they type, shows
 * them grouped with parcours first, and is driven from the keyboard: ⌘K (or
 * Ctrl+K) from anywhere, arrows to walk the list, ↵ to open, esc to dismiss.
 */

/** The domain's own colour, for its meaning: never the accent. */
const CAT_COLORS: Record<string, string> = {
  CYBERSEC: "var(--color-category-cybersec)",
  DEV: "var(--color-category-dev)",
  NETWORK: "var(--color-category-network)",
};

const KIND_MARK: Record<SearchKind, string> = {
  // A flag, the destination: the hexagon it used to be was the old art direction.
  path: "M3 13V2h8l-2 3 2 3H3",
  lesson: "M3 2h7l3 3v9H3z",
  note: "M3 2h9v12H3zM5 5h5M5 8h5M5 11h3",
};

/** Long enough to stop typing, short enough not to feel like waiting. */
const DEBOUNCE_MS = 180;
/** Matches MIN_SEARCH_LENGTH on the server; below it, nothing is requested. */
const MIN_LENGTH = 2;

function KindGlyph({ kind }: { kind: SearchKind }): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 15 15" fill="none" aria-hidden="true">
      <path
        d={KIND_MARK[kind]}
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function GlobalSearch(): React.ReactElement {
  const router = useRouter();
  const [term, setTerm] = useState("");
  const [groups, setGroups] = useState<SearchGroup[]>([]);
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cursor, setCursor] = useState(0);
  /** The term the shown results belong to, so "no results" never lies mid-flight. */
  const [answered, setAnswered] = useState("");

  // The hint follows the keyboard in front of the reader: ⌘ means nothing on
  // Windows or Linux. The server cannot know, so it renders Ctrl and a Mac
  // switches after mount.
  const [shortcut, setShortcut] = useState("Ctrl K");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setShortcut("⌘K");
  }, []);

  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = flatten(groups);
  const trimmed = term.trim();

  // ── Query, debounced, with the previous request abandoned ────────────────
  useEffect(() => {
    if (trimmed.length < MIN_LENGTH) {
      setGroups([]);
      setAnswered("");
      setLoading(false);
      setSearchError(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setSearchError(false);
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
          return response.json() as Promise<{ groups?: SearchGroup[] }>;
        })
        .then((payload) => {
          setGroups(payload.groups ?? []);
          setAnswered(trimmed);
          setCursor(0);
          setLoading(false);
        })
        .catch(() => {
          // An aborted request is the normal case here: the reader kept typing.
          if (!controller.signal.aborted) {
            setGroups([]);
            setSearchError(true);
            setLoading(false);
          }
        });
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  // ── ⌘K / Ctrl+K from anywhere, and a click outside to dismiss ────────────
  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      }
    }
    function onPointer(event: MouseEvent): void {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    }
    // The site's right-click menu: "Rechercher « … »" and "Rechercher sur CyberLearn".
    function onSearch(event: Event): void {
      const asked = detailString(event, "term");
      if (asked === null) return;
      if (asked) setTerm(asked);
      inputRef.current?.focus();
      inputRef.current?.select();
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(SEARCH_EVENT, onSearch);
    document.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(SEARCH_EVENT, onSearch);
      document.removeEventListener("mousedown", onPointer);
    };
  }, []);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      inputRef.current?.blur();
      router.push(href);
    },
    [router],
  );

  function onInputKey(event: React.KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (results.length === 0) return;
      event.preventDefault();
      setOpen(true);
      setCursor((current) => {
        const next = event.key === "ArrowDown" ? current + 1 : current - 1;
        return (next + results.length) % results.length;
      });
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const target = results[cursor];
      // Nothing highlighted - or nothing found - still gets them somewhere:
      // the catalogue, with the term they typed.
      if (target) go(target.href);
      else if (trimmed.length > 0) go(`/lessons?q=${encodeURIComponent(trimmed)}`);
    }
  }

  const showPanel = open && trimmed.length >= MIN_LENGTH;
  const nothingFound = !searchError && answered === trimmed && !loading && results.length === 0;
  let index = -1;

  return (
    <>
      <button
        type="button"
        className="md:hidden inline-flex items-center justify-center"
        aria-label="Rechercher sur CyberLearn"
        aria-expanded={mobileOpen}
        onClick={() => {
          setMobileOpen((prev) => {
            const next = !prev;
            if (next) {
              setOpen(true);
              queueMicrotask(() => {
                inputRef.current?.focus();
              });
            }
            return next;
          });
        }}
        style={{
          width: 44,
          height: 44,
          background: "transparent",
          border: "1px solid var(--color-border-default)",
          color: "var(--color-text-secondary)",
          cursor: "pointer",
          flexShrink: 0,
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M11 11 L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      <div
        ref={boxRef}
        className={
          mobileOpen
            ? "chrome-search block fixed left-3 right-3 top-[60px] z-50 md:static md:block"
            : "chrome-search hidden md:block"
        }
        data-global-search=""
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          style={{
            position: "absolute",
            left: 12,
            top: 20,
            transform: "translateY(-50%)",
            color: "var(--color-text-secondary)",
            pointerEvents: "none",
          }}
          aria-hidden="true"
        >
          <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M11 11 L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>

        <input
          ref={inputRef}
          type="search"
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
          }}
          onKeyDown={onInputKey}
          placeholder="Rechercher un parcours, une leçon, une note…"
          className="navbar-search-input"
          style={{
            width: "100%",
            height: 40,
            padding: "0 60px 0 36px",
            background: "#121418",
            border: "1px solid #303137",
            borderRadius: 0,
            color: "#f4f2ed",
            fontFamily: "var(--font-interface)",
            fontSize: 13,
            outline: "none",
          }}
          aria-label="Rechercher"
          aria-keyshortcuts="Control+K Meta+K"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls="global-search-results"
          aria-autocomplete="list"
          aria-activedescendant={
            showPanel && results[cursor] ? `gs-opt-${String(cursor)}` : undefined
          }
        />

        <span
          style={{
            position: "absolute",
            right: 8,
            top: 20,
            transform: "translateY(-50%)",
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            color: "#aaa79f",
            border: "1px solid #303137",
            padding: "1px 5px",
            borderRadius: 0,
            pointerEvents: "none",
            opacity: term.length > 0 ? 0 : 1,
            transition: "opacity 140ms ease",
          }}
        >
          {shortcut}
        </span>

        {showPanel ? (
          <div
            id="global-search-results"
            role="listbox"
            aria-label="Résultats"
            className="gs-panel"
          >
            {groups.map((group) => (
              <div key={group.kind}>
                <div className="gs-group-label">{group.label}</div>
                {group.results.map((result) => {
                  index += 1;
                  const position = index;
                  return (
                    <SearchRow
                      key={`${result.kind}-${result.id}`}
                      result={result}
                      active={position === cursor}
                      optionId={`gs-opt-${String(position)}`}
                      onHover={() => {
                        setCursor(position);
                      }}
                      onPick={() => {
                        go(result.href);
                      }}
                    />
                  );
                })}
              </div>
            ))}

            {searchError ? (
              <div className="gs-empty" role="alert">
                Recherche indisponible pour le moment. Réessaie.
              </div>
            ) : null}

            {nothingFound ? (
              <div className="gs-empty">
                Aucun résultat pour «&nbsp;{trimmed}&nbsp;»
                <button
                  type="button"
                  className="gs-empty-action"
                  onClick={() => {
                    setMobileOpen(false);
                    go(`/lessons?q=${encodeURIComponent(trimmed)}`);
                  }}
                >
                  Chercher dans le catalogue
                </button>
              </div>
            ) : null}

            {loading && results.length === 0 && !nothingFound && !searchError ? (
              <div className="gs-empty">Recherche…</div>
            ) : null}

            {results.length > 0 ? (
              <div className="gs-footer">
                <span>↑↓ naviguer</span>
                <span>↵ ouvrir</span>
                <span>esc fermer</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );
}

function SearchRow({
  result,
  active,
  optionId,
  onHover,
  onPick,
}: {
  result: SearchResult;
  active: boolean;
  optionId: string;
  onHover: () => void;
  onPick: () => void;
}): React.ReactElement {
  const color = result.category
    ? (CAT_COLORS[result.category] ?? "var(--cosmetic-accent)")
    : "var(--color-text-secondary)";
  return (
    <button
      type="button"
      id={optionId}
      role="option"
      aria-selected={active}
      className={`gs-row${active ? " gs-row--active" : ""}`}
      onMouseEnter={onHover}
      onClick={onPick}
    >
      <span className="gs-row-mark" style={{ color }}>
        <KindGlyph kind={result.kind} />
      </span>
      <span className="gs-row-text">
        <span className="gs-row-title">{result.title}</span>
        <span className="gs-row-sub">{result.subtitle}</span>
      </span>
      <span className="gs-row-meta">{result.meta}</span>
    </button>
  );
}
