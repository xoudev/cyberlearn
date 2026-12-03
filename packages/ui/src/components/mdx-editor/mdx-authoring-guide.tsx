"use client";

import type React from "react";
import { useMemo, useState } from "react";
import { ACCENT, BORDER, MONO } from "../../lib/palette.js";
import {
  filterGuide,
  guideSections,
  type GuideEntry,
  type GuideGroup,
  type GuideSection,
} from "../mdx-guide-sections";

const GUIDE_SECTIONS: GuideSection[] = guideSections();

/* Starter code goes in starterCode, between backticks: written between the
 * tags, the braces of a C or JavaScript body are an MDX expression, and the
 * check refused the lesson once the snippet was inserted. */
export const SANDBOX_DEFAULTS: Record<string, string> = {
  python: 'print("Hello, World!")',
  javascript: 'console.log("Hello, World!");',
  c: '#include <stdio.h>\n\nint main() {\n    printf("Hello, World!\\\\n");\n    return 0;\n}',
  asm: "global main\nsection .text\nmain:\n    mov rax, 42\n    println rax\n    ret",
};

function GuideRow({
  entry,
  accent,
  onInsert,
}: {
  entry: GuideEntry;
  accent: string;
  onInsert: (s: string) => void;
}): React.ReactElement {
  const [done, setDone] = useState(false);
  const [hov, setHov] = useState(false);
  const firstLine = entry.snippet.split("\n")[0] ?? "";
  const preview = firstLine.length > 36 ? firstLine.slice(0, 33) + "…" : firstLine;

  return (
    <div style={{ borderBottom: "1px solid var(--color-border-subtle)", padding: "5px 0" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <code
          style={{
            flex: 1,
            fontFamily: MONO,
            fontSize: 10.5,
            color: "var(--color-text-faint)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {preview || entry.label}
        </code>
        <button
          type="button"
          title={entry.snippet}
          onMouseEnter={() => {
            setHov(true);
          }}
          onMouseLeave={() => {
            setHov(false);
          }}
          onClick={() => {
            onInsert(entry.snippet);
            setDone(true);
            setTimeout(() => {
              setDone(false);
            }, 900);
          }}
          style={{
            flexShrink: 0,
            minHeight: 44,
            minWidth: 44,
            padding: "0 10px",
            border: `1px solid ${
              done
                ? "color-mix(in srgb, var(--cosmetic-accent) 40%, transparent)"
                : hov
                  ? `color-mix(in srgb, ${accent} 40%, transparent)`
                  : "var(--color-border-default)"
            }`,
            background: done
              ? "color-mix(in srgb, var(--cosmetic-accent) 10%, transparent)"
              : hov
                ? `color-mix(in srgb, ${accent} 7%, transparent)`
                : "transparent",
            color: done ? ACCENT : hov ? accent : "var(--color-text-secondary)",
            fontFamily: MONO,
            fontSize: 11,
            fontWeight: 700,
            cursor: "pointer",
            transition: "all 120ms ease",
          }}
        >
          {done ? "✓" : entry.label}
        </button>
      </div>
      {entry.description && (
        <div
          style={{
            fontFamily: "var(--font-sans, system-ui, sans-serif)",
            fontSize: 12,
            lineHeight: 1.5,
            color: "var(--color-text-muted)",
            marginTop: 2,
          }}
        >
          {entry.description}
        </div>
      )}
    </div>
  );
}

function GuideGroupBlock({
  group,
  accent,
  onInsert,
}: {
  group: GuideGroup;
  accent: string;
  onInsert: (s: string) => void;
}): React.ReactElement {
  return (
    <div style={{ marginTop: group.name === undefined ? 0 : 10 }}>
      {group.name !== undefined && (
        <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginBottom: 2 }}>
          <code
            style={{
              fontFamily: MONO,
              fontSize: 10.5,
              fontWeight: 700,
              color: "var(--color-text-secondary)",
            }}
          >
            &lt;{group.name}&gt;
          </code>
          <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{group.label}</span>
          {group.docUrl !== undefined && (
            <a
              href={group.docUrl}
              target="_blank"
              rel="noreferrer"
              title="Sa section du guide de rédaction"
              style={{
                marginLeft: "auto",
                fontFamily: "var(--font-sans, system-ui, sans-serif)",
                fontSize: 12,
                fontWeight: 600,
                color: accent,
                textDecoration: "none",
              }}
            >
              Guide ↗
            </a>
          )}
        </div>
      )}
      {group.description !== undefined && (
        <p
          style={{
            margin: "0 0 4px",
            fontSize: 12,
            lineHeight: 1.5,
            color: "var(--color-text-muted)",
          }}
        >
          {group.description}
        </p>
      )}
      {group.entries.map((entry) => (
        <GuideRow key={entry.label} entry={entry} accent={accent} onInsert={onInsert} />
      ))}
    </div>
  );
}

export function MdxGuide({ onInsert }: { onInsert: (s: string) => void }): React.ReactElement {
  const [query, setQuery] = useState("");
  const sections = useMemo(() => filterGuide(GUIDE_SECTIONS, query), [query]);
  const componentCount = GUIDE_SECTIONS.reduce(
    (count, section) => count + section.groups.filter((g) => g.name !== undefined).length,
    0,
  );

  return (
    <div
      className="mdx-editor-guide"
      style={{ height: "100%", overflowY: "auto", background: "var(--color-bg-elevated)" }}
    >
      <div
        style={{
          position: "sticky",
          top: 0,
          background: "var(--color-bg-elevated)",
          zIndex: 1,
          borderBottom: "1px solid var(--color-border-subtle)",
        }}
      >
        <div
          style={{
            fontFamily: "var(--font-sans, system-ui, sans-serif)",
            fontSize: 12,
            color: "var(--color-text-muted)",
            padding: "10px 16px 6px",
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <b style={{ color: "var(--color-text-secondary)", fontWeight: 600 }}>Guide MDX</b>
          <span style={{ marginLeft: "auto" }}>{componentCount} composants · clic → insérer</span>
        </div>
        <div style={{ padding: "0 16px 8px" }}>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            placeholder="Chercher un composant, un scénario, un langage…"
            aria-label="Chercher dans le guide"
            style={{
              width: "100%",
              boxSizing: "border-box",
              height: 44,
              background: "var(--color-bg-base)",
              border: `1px solid ${BORDER}`,
              color: "var(--color-text-primary)",
              fontFamily: "var(--font-sans, system-ui, sans-serif)",
              fontSize: 13,
              padding: "0 12px",
            }}
          />
        </div>
      </div>
      <div style={{ padding: "4px 16px 32px" }}>
        {sections.length === 0 && (
          <p
            style={{
              margin: "16px 0",
              fontSize: 13,
              color: "var(--color-text-muted)",
            }}
          >
            Rien ne correspond à « {query.trim()} ».
          </p>
        )}
        {sections.map((section) => (
          <div key={section.id} style={{ marginTop: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 5 }}>
              <span
                style={{
                  width: 5,
                  height: 5,
                  background: section.accent,
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontFamily: "var(--font-display, sans-serif)",
                  fontSize: 15,
                  fontWeight: 700,
                  letterSpacing: "0.01em",
                  color: section.accent,
                  textTransform: "uppercase",
                }}
              >
                {section.title}
              </span>
              <div style={{ flex: 1, height: 1, background: "var(--color-border-subtle)" }} />
            </div>
            {section.groups.map((group) => (
              <GuideGroupBlock
                key={group.name ?? group.label}
                group={group}
                accent={section.accent}
                onInsert={onInsert}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
