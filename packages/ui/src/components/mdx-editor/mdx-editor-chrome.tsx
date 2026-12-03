"use client";

import type React from "react";
import { useState } from "react";
import { ACCENT, BORDER, MONO } from "../../lib/palette.js";

export function TBtn({
  label,
  title,
  onClick,
  active = false,
  mono = false,
}: {
  label: React.ReactNode;
  title: string;
  onClick: () => void;
  active?: boolean;
  mono?: boolean;
}): React.ReactElement {
  const [hov, setHov] = useState(false);
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onClick={onClick}
      onMouseEnter={() => {
        setHov(true);
      }}
      onMouseLeave={() => {
        setHov(false);
      }}
      style={{
        height: 44,
        minWidth: 44,
        padding: "0 10px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: active || hov ? "var(--color-bg-overlay)" : "transparent",
        border: active ? `1px solid ${BORDER}` : "1px solid transparent",
        color: active ? ACCENT : hov ? "var(--color-text-primary)" : "var(--color-text-muted)",
        fontFamily: mono ? MONO : "var(--font-sans, system-ui, sans-serif)",
        fontWeight: mono ? 700 : 600,
        fontSize: 13,
        cursor: "pointer",
        transition: "all 120ms ease",
        flexShrink: 0,
      }}
    >
      {label}
    </button>
  );
}

export function Sep(): React.ReactElement {
  return (
    <span style={{ width: 1, height: 20, background: BORDER, flexShrink: 0, margin: "0 4px" }} />
  );
}

/** The language or variant beside a toolbar button: a control, so 44px like one. */
export const TOOL_SELECT: React.CSSProperties = {
  height: 44,
  background: "var(--color-bg-elevated)",
  border: `1px solid ${BORDER}`,
  color: "var(--color-text-secondary)",
  fontFamily: MONO,
  fontSize: 12,
  cursor: "pointer",
  padding: "0 6px",
};

export interface PaneIds {
  editor: string;
  preview: string;
  editorTab: string;
  previewTab: string;
}

/**
 * « Éditeur » and « Aperçu » where the panel is too narrow for both: a tablist
 * as WAI-ARIA describes it, the arrow keys, Home and End moving the selection
 * and the focus together, only the selected tab in the Tab order.
 */
export function PaneTabs({
  ids,
  pane,
  secondLabel,
  onSelect,
}: {
  ids: PaneIds;
  pane: "editor" | "preview";
  /** « Aperçu », or « Guide » while the guide is what the second pane holds. */
  secondLabel: string;
  onSelect: (pane: "editor" | "preview") => void;
}): React.ReactElement {
  const tabs = [
    { pane: "editor", id: ids.editorTab, controls: ids.editor, label: "Éditeur" },
    { pane: "preview", id: ids.previewTab, controls: ids.preview, label: secondLabel },
  ] as const;
  const choose = (next: "editor" | "preview"): void => {
    onSelect(next);
    document.getElementById(next === "editor" ? ids.editorTab : ids.previewTab)?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label="Éditeur ou aperçu"
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        background: "var(--color-bg-elevated)",
        borderBottom: `1px solid ${BORDER}`,
        flexShrink: 0,
      }}
    >
      {tabs.map((tab) => {
        const selected = tab.pane === pane;
        return (
          <button
            key={tab.pane}
            type="button"
            role="tab"
            id={tab.id}
            aria-selected={selected}
            aria-controls={tab.controls}
            tabIndex={selected ? 0 : -1}
            onClick={() => {
              onSelect(tab.pane);
            }}
            onKeyDown={(event) => {
              const next =
                event.key === "ArrowLeft" || event.key === "Home"
                  ? "editor"
                  : event.key === "ArrowRight" || event.key === "End"
                    ? "preview"
                    : null;
              if (next === null) return;
              event.preventDefault();
              choose(next);
            }}
            style={{
              minHeight: 44,
              padding: "0 16px",
              border: 0,
              borderBottom: `2px solid ${selected ? ACCENT : "transparent"}`,
              background: "transparent",
              color: selected ? "var(--color-text-primary)" : "var(--color-text-muted)",
              fontFamily: "var(--font-sans, system-ui, sans-serif)",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
