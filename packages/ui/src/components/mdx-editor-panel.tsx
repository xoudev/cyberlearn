"use client";

/**
 * The lesson editor: a column of blocks or Monaco over the same MDX, a
 * toolbar, a live preview and a guide to every component the MDX pipeline
 * understands, built from the registry in @cyberlearn/lib
 * (mdx-guide-sections.ts) so that it lists all of them.
 *
 * Blocks first: the lesson as headings, text and components drawn as forms
 * (block-editor/), which is how most of a lesson gets written. The code is
 * one click away and stays the lesson itself: switching views changes
 * nothing in it, and MDX that does not cut into blocks keeps the code view,
 * with the parser's reason.
 *
 * Shared rather than copied because both people who write lessons deserve the
 * same tool - the admin writing the catalogue, and a teacher writing for their
 * own class. Two copies would mean a component added to the pipeline gets a
 * guide entry in one editor and not the other, and the teacher quietly ends up
 * with the lesser half of the product.
 *
 * Two previews. The real one is the site's: given a `preview` prop, the panel
 * sends the draft to the site after each pause in typing and frames the page
 * the site renders, with the lesson components themselves (mdx-preview-frame).
 * The quick one is a deliberate approximation: it reads the MDX with regular
 * expressions so it can run on every keystroke without the remark/rehype
 * chain. It is what the panel has without a `preview`, and a switch away with.
 *
 * Side by side only where both halves keep a width worth writing in
 * (SPLIT_MIN_PANEL_WIDTH, measured on the panel itself, so whatever sits
 * beside it - a sidebar, a gutter - is counted). Narrower, the editor
 * takes the whole width and a pair of tabs, « Éditeur » and « Aperçu », shows
 * one or the other; both stay mounted, so Monaco keeps its undo history and
 * the site's frame its page. The separator between the halves moves, by
 * pointer or by arrow key, and the browser remembers where it was left
 * (mdx-editor-layout). The panel is 620px high unless told otherwise; `fill`
 * hands it its container's height, which is how the console's studio gives it
 * the window.
 */

import { ACCENT, BORDER, MONO } from "../lib/palette.js";
import type React from "react";
import { useRef, useState, useEffect, useCallback, useId, useMemo } from "react";
import dynamic from "next/dynamic";
import type { OnMount, BeforeMount } from "@monaco-editor/react";
import { parseLessonBlocks } from "@cyberlearn/lib/mdx-blocks";
import { BlockEditor } from "./block-editor/block-editor";
import { MDX_EDITOR_THEME, mdxEditorTheme } from "./mdx-editor-theme";
import {
  clampSplit,
  opensSplit,
  readStoredSplit,
  SPLIT_DEFAULT,
  SPLIT_MAX,
  SPLIT_MIN,
  SPLIT_STEP,
  splitAt,
  storeSplit,
} from "./mdx-editor-layout";
import { MdxPreviewFrame, PaneButton, type MdxEditorPreview } from "./mdx-preview-frame";
import { inLessonOrder, LESSON_CHECK_OWNER, type MdxProblem, problemMarkers } from "./mdx-problems";
import { MdxGuide } from "./mdx-editor/mdx-authoring-guide";
import { MdxCodeToolbar } from "./mdx-editor/mdx-code-toolbar";
import { PaneTabs, Sep, TBtn } from "./mdx-editor/mdx-editor-chrome";
import { MdxPreview } from "./mdx-editor/mdx-fallback-preview";

export { useLessonPreview } from "./mdx-preview-frame";
export type { LessonPreviewAction, MdxEditorPreview, MdxPreviewResult } from "./mdx-preview-frame";
export type { MdxProblem } from "./mdx-problems";
export { MOBILE_PREVIEW_WIDTH, type PreviewDevice } from "./mdx-editor-layout";

type EditorInstance = Parameters<OnMount>[0];
const DANGER = "var(--color-danger)";

/**
 * The part of Monaco's namespace the panel uses: the markers, and the keys of
 * the save shortcut. Its own types do not resolve in this package
 * (monaco-editor is @monaco-editor/react's dependency, not this one's), so
 * the members are typed here.
 */
interface MarkerApi {
  editor: {
    setModelMarkers: (
      model: unknown,
      owner: string,
      markers: (ReturnType<typeof problemMarkers>[number] & { severity: number })[],
    ) => void;
  };
  MarkerSeverity: { Error: number };
  KeyMod: { CtrlCmd: number };
  KeyCode: { KeyS: number };
}

// Dynamic import: Monaco has no SSR support
const MonacoEditor = dynamic(() => import("@monaco-editor/react").then((m) => m.default), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: "100%",
        background: "var(--color-bg-base)",
        display: "grid",
        placeItems: "center",
        color: "var(--color-text-muted)",
        fontFamily: "var(--font-mono)",
        fontSize: 11,
        letterSpacing: "0.1em",
      }}
    >
      {"// chargement éditeur…"}
    </div>
  ),
});

export interface MdxEditorPanelProps {
  value: string;
  onChange: (v: string) => void;
  /** The site's rendering of the draft, when the app provides it (useLessonPreview). */
  preview?: MdxEditorPreview;
  /**
   * What the last save's content check found, each at its line and column:
   * marked in the editor and listed above it. A save that ran the check sends
   * a new array, empty when the content passed; one that stopped before it (a
   * title the form refused) sends none, and what is on show stays. The site's
   * preview, when it answers for a later draft, replaces them with what it
   * found.
   */
  problems?: readonly MdxProblem[] | undefined;
  /** The height of the editor and its preview, under the toolbar. 620px when left out. */
  height?: number | string;
  /** Takes all of its container's height instead, which the container must have. */
  fill?: boolean;
  /**
   * What ⌘S (Ctrl+S) does from the code view, where Monaco has the keyboard.
   * The block view's fields are plain inputs: the app's own listener on the
   * window (useSaveShortcut) takes the shortcut there.
   */
  onSave?: (() => void) | undefined;
}

export function MdxEditorPanel({
  value,
  onChange,
  preview,
  problems,
  height = 620,
  fill = false,
  onSave,
}: MdxEditorPanelProps): React.ReactElement {
  const editorRef = useRef<EditorInstance | null>(null);
  const monacoRef = useRef<MarkerApi | null>(null);
  /** Where to go once Monaco is there, when a problem is opened from the block view. */
  const pendingReveal = useRef<MdxProblem | null>(null);
  const [mounts, setMounts] = useState(0);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  // The problems on show: the last save's, until the preview answers for a
  // later draft. A save is told apart by its array, not by what it holds: the
  // same faults saved again after the preview cleared them are a new finding.
  // The array is the action state's, so a render of the page keeps it.
  const [shown, setShown] = useState<readonly MdxProblem[]>(problems ?? []);
  const [received, setReceived] = useState(problems);
  if (problems !== received) {
    setReceived(problems);
    if (problems !== undefined) setShown(problems);
  }
  const [split, setSplit] = useState(true);
  const baseId = useId();
  const ids = useMemo(
    () => ({
      editor: `${baseId}-editor`,
      preview: `${baseId}-preview`,
      editorTab: `${baseId}-editor-tab`,
      previewTab: `${baseId}-preview-tab`,
    }),
    [baseId],
  );
  const [quickPreview, setQuickPreview] = useState(value);
  const [showGuide, setShowGuide] = useState(false);
  const [editorMode, setEditorMode] = useState<"blocks" | "code">(() =>
    parseLessonBlocks(value).ok ? "blocks" : "code",
  );
  const [blocksProblem, setBlocksProblem] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"site" | "quick">("site");
  const sitePreview = preview !== undefined && previewMode === "site";

  // The editor's share of the width: the default on the server and on the
  // first render, then what this browser kept.
  const [splitPct, setSplitPct] = useState(SPLIT_DEFAULT);
  const [dragging, setDragging] = useState(false);
  const gridRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const stored = readStoredSplit();
    if (stored !== null) setSplitPct(stored);
  }, []);
  // Whether the panel is wide enough for both halves: measured as it mounts,
  // then again whenever it is resized (a window, a sidebar, a disclosure
  // opening above it). Until it is measured (null), laid out as the server
  // renders it: both.
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const measure = (): void => {
      setWide(opensSplit(panel.getBoundingClientRect().width));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => {
      observer.disconnect();
    };
  }, []);
  // Side by side, or one pane at a time behind the tabs: on a narrow panel,
  // or on a wide one whose author turned the split off.
  const sideBySide = (wide ?? true) && split;
  const [pane, setPane] = useState<"editor" | "preview">("editor");
  const showsEditor = sideBySide || pane === "editor";
  const showsPreview = sideBySide || pane === "preview";
  // The preview is mounted the first time it is seen, once the panel has been
  // measured, and kept from then on: a phone that never opens it sends
  // nothing to the site, and switching tabs does not reload the frame.
  const [previewMounted, setPreviewMounted] = useState(false);
  if (wide !== null && showsPreview && !previewMounted) setPreviewMounted(true);
  const moveSplit = useCallback((next: number, keep: boolean) => {
    const clamped = clampSplit(next);
    setSplitPct(clamped);
    if (keep) storeSplit(clamped);
  }, []);

  // Debounced quick preview update
  useEffect(() => {
    const t = setTimeout(() => {
      setQuickPreview(value);
    }, 350);
    return () => {
      clearTimeout(t);
    };
  }, [value]);

  const lineCount = value.split("\n").length;
  const charCount = value.length;

  const revealProblem = useCallback((problem: MdxProblem) => {
    const ed = editorRef.current;
    if (!ed) return;
    ed.revealLineInCenter(problem.line);
    ed.setPosition({ lineNumber: problem.line, column: problem.column });
    ed.focus();
  }, []);

  const handleMount = useCallback<OnMount>(
    (editor, monaco) => {
      editorRef.current = editor;
      // Monaco's namespace, read through MarkerApi: its own type does not resolve here.
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      monacoRef.current = monaco;
      // Re-runs the markers' effect: a new editor has a new model.
      setMounts((n) => n + 1);
      // Monaco keeps the keys it is given a command for: the browser's own
      // "save the page" never opens over the editor, and the app's listener on
      // the window is not called a second time.
      const keys = monacoRef.current;
      if (onSaveRef.current !== undefined && keys !== null) {
        editor.addCommand(keys.KeyMod.CtrlCmd | keys.KeyCode.KeyS, () => {
          onSaveRef.current?.();
        });
      }
      const pending = pendingReveal.current;
      pendingReveal.current = null;
      if (pending !== null) revealProblem(pending);
    },
    [revealProblem],
  );

  // The problems as Monaco markers, under the text they point at.
  useEffect(() => {
    const model = editorRef.current?.getModel();
    const monaco = monacoRef.current;
    if (!model || !monaco) return;
    const markers = problemMarkers(shown, model.getLineCount(), (line) =>
      model.getLineContent(line),
    ).map((marker) => ({ ...marker, severity: monaco.MarkerSeverity.Error }));
    monaco.editor.setModelMarkers(model, LESSON_CHECK_OWNER, markers);
  }, [shown, mounts, editorMode]);

  const openProblem = useCallback(
    (problem: MdxProblem) => {
      // Behind the tabs, the editor is shown first: the line is in it.
      setPane("editor");
      if (editorMode === "code") {
        revealProblem(problem);
        return;
      }
      // The block view has no lines: the code view opens, and goes there
      // once Monaco has mounted.
      pendingReveal.current = problem;
      setBlocksProblem(null);
      setEditorMode("code");
    },
    [editorMode, revealProblem],
  );

  const listed = useMemo(() => inLessonOrder(shown), [shown]);
  // Defined at each mount, not once per page: the cursor is the accent equipped
  // now, read under the panel (mdx-editor-theme.ts).
  const handleBefore = useCallback<BeforeMount>((monaco) => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
    monaco.editor.defineTheme(MDX_EDITOR_THEME, mdxEditorTheme(panelRef.current));
  }, []);

  // Insert raw text at cursor; in the block view, as blocks at the end.
  const insertAt = useCallback(
    (text: string) => {
      if (editorMode === "blocks") {
        onChange(`${value.trimEnd()}\n\n${text.trim()}\n`);
        return;
      }
      const ed = editorRef.current;
      if (!ed) return;
      const sel = ed.getSelection();
      if (!sel) return;
      ed.executeEdits("toolbar", [{ range: sel, text, forceMoveMarkers: true }]);
      ed.focus();
    },
    [editorMode, onChange, value],
  );

  // Wrap selection (or placeholder) with before/after
  const wrap = useCallback((before: string, after: string, placeholder = "texte") => {
    const ed = editorRef.current;
    if (!ed) return;
    const sel = ed.getSelection();
    if (!sel) return;
    const inner = ed.getModel()?.getValueInRange(sel) ?? placeholder;
    ed.executeEdits("toolbar", [
      { range: sel, text: `${before}${inner}${after}`, forceMoveMarkers: true },
    ]);
    ed.focus();
  }, []);

  // Toggle prefix on current line
  const toggleLinePrefix = useCallback((prefix: string) => {
    const ed = editorRef.current;
    if (!ed) return;
    const pos = ed.getPosition();
    if (!pos) return;
    const model = ed.getModel();
    if (!model) return;
    const current = model.getLineContent(pos.lineNumber);
    const range = {
      startLineNumber: pos.lineNumber,
      startColumn: 1,
      endLineNumber: pos.lineNumber,
      endColumn: model.getLineMaxColumn(pos.lineNumber),
    };
    ed.executeEdits("toolbar", [
      {
        range,
        text: current.startsWith(prefix) ? current.slice(prefix.length) : `${prefix}${current}`,
        forceMoveMarkers: true,
      },
    ]);
    ed.focus();
  }, []);

  return (
    <div
      ref={panelRef}
      className="mdx-editor-panel"
      style={{
        border: `1px solid ${BORDER}`,
        overflow: "hidden",
        background: "var(--color-bg-base)",
        display: "flex",
        flexDirection: "column",
        height: fill ? "100%" : undefined,
        minHeight: 0,
      }}
    >
      {/* ── Toolbar ───────────────────────────────────────────────────── */}
      <div
        className="mdx-editor-toolbar"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 2,
          background: "var(--color-bg-elevated)",
          borderBottom: `1px solid ${BORDER}`,
          minHeight: 52,
          padding: "4px 10px",
          overflowX: "auto",
          flexShrink: 0,
        }}
      >
        {/* Blocks or code: the same lesson, two views */}
        <TBtn
          label="Blocs"
          title="Éditer par blocs : un champ pour chaque chose"
          active={editorMode === "blocks"}
          onClick={() => {
            const parsed = parseLessonBlocks(value);
            if (parsed.ok) {
              setBlocksProblem(null);
              setEditorMode("blocks");
            } else {
              setBlocksProblem(parsed.error);
            }
          }}
        />
        <TBtn
          label="Code"
          title="Éditer le MDX"
          active={editorMode === "code"}
          onClick={() => {
            setBlocksProblem(null);
            setEditorMode("code");
          }}
        />

        <Sep />

        {editorMode === "code" && (
          <MdxCodeToolbar wrap={wrap} toggleLinePrefix={toggleLinePrefix} insertAt={insertAt} />
        )}

        {/* Right side - guide + split toggle */}
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            onClick={() => {
              const next = !showGuide;
              // One pane at a time: the guide is in the second one, shown at once.
              if (next) setPane("preview");
              setShowGuide(next);
            }}
            title={showGuide ? "Masquer le guide" : "Guide MDX · référence des composants"}
            aria-pressed={showGuide}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              height: 44,
              padding: "0 12px",
              background: showGuide ? "var(--color-bg-overlay)" : "transparent",
              border: `1px solid ${showGuide ? ACCENT : BORDER}`,
              color: showGuide ? ACCENT : "var(--color-text-secondary)",
              fontFamily: "var(--font-sans, system-ui, sans-serif)",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              transition: "all 140ms ease",
              flexShrink: 0,
            }}
          >
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinecap="round"
            >
              <circle cx="5" cy="5" r="4" />
              <path d="M3.5 4 C3.5 3 6.5 3 6.5 5 C6.5 6 5 6 5 7" />
              <circle cx="5" cy="8.2" r="0.5" fill="currentColor" stroke="none" />
            </svg>
            Guide
          </button>
          {/* Only where both halves fit: narrower, the tabs below take its place. */}
          {wide !== false && (
            <button
              type="button"
              onClick={() => {
                setSplit((v) => !v);
              }}
              title={split ? "Vue éditeur seul" : "Vue scindée"}
              aria-pressed={split}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                height: 44,
                padding: "0 12px",
                background: "transparent",
                border: `1px solid ${split ? ACCENT : BORDER}`,
                color: split ? ACCENT : "var(--color-text-secondary)",
                fontFamily: "var(--font-sans, system-ui, sans-serif)",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 140ms ease",
                flexShrink: 0,
              }}
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <rect
                  x="0.5"
                  y="0.5"
                  width="5"
                  height="11"
                  rx="0.5"
                  stroke="currentColor"
                  strokeWidth={1.2}
                />
                <rect
                  x="6.5"
                  y="0.5"
                  width="5"
                  height="11"
                  rx="0.5"
                  stroke="currentColor"
                  strokeWidth={1.2}
                />
              </svg>
              Côte à côte
            </button>
          )}
        </div>
      </div>

      {blocksProblem !== null && (
        <p
          role="alert"
          style={{
            margin: 0,
            padding: "8px 14px",
            borderBottom: `1px solid color-mix(in srgb, ${DANGER} 33%, transparent)`,
            background: "color-mix(in srgb, var(--color-danger) 7%, transparent)",
            color: "var(--color-text-primary)",
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          <b style={{ color: DANGER, fontWeight: 700 }}>Pas de blocs · </b>
          Le MDX ne se découpe pas en blocs : {blocksProblem}. Corrige-le ici, puis réessaie.
        </p>
      )}

      {listed.length > 0 && (
        <div
          role="region"
          aria-label="Problèmes du contenu"
          style={{
            maxHeight: 168,
            overflowY: "auto",
            padding: "6px 14px",
            borderBottom: `1px solid color-mix(in srgb, ${DANGER} 33%, transparent)`,
            background: "color-mix(in srgb, var(--color-danger) 7%, transparent)",
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          <b style={{ color: DANGER, fontWeight: 700 }}>À corriger · {listed.length}</b>
          <ul style={{ listStyle: "none", margin: "4px 0 0", padding: 0 }}>
            {listed.map((problem, index) => (
              <li
                key={`${String(problem.line)}:${String(problem.column)}:${String(index)}`}
                style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}
              >
                <button
                  type="button"
                  title={`Aller à la ligne ${String(problem.line)}, colonne ${String(problem.column)}`}
                  onClick={() => {
                    openProblem(problem);
                  }}
                  style={{
                    flexShrink: 0,
                    minHeight: 44,
                    minWidth: 44,
                    padding: "0 8px",
                    border: `1px solid ${BORDER}`,
                    background: "transparent",
                    color: "var(--color-text-secondary)",
                    fontFamily: MONO,
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  L{problem.line}:{problem.column}
                </button>
                <span style={{ color: "var(--color-text-primary)" }}>{problem.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── One pane at a time: the tabs ─────────────────────────────── */}
      {!sideBySide && (
        <PaneTabs
          ids={ids}
          pane={pane}
          secondLabel={showGuide ? "Guide" : "Aperçu"}
          onSelect={setPane}
        />
      )}

      {/* ── Editor + Preview ──────────────────────────────────────────── */}
      <div
        ref={gridRef}
        className="mdx-editor-panes"
        data-split={sideBySide}
        style={{
          display: "grid",
          gridTemplateColumns: sideBySide
            ? `${String(splitPct)}% 7px minmax(0, 1fr)`
            : "minmax(0, 1fr)",
          gridTemplateRows: "minmax(0, 1fr)",
          ...(fill ? { flex: 1, minHeight: 0 } : { height, flexShrink: 0 }),
          userSelect: dragging ? "none" : undefined,
        }}
      >
        {/* Blocks, or the Monaco editor. Hidden rather than unmounted behind
            the tabs: Monaco keeps its history, and lays itself out again when
            it is shown (automaticLayout). */}
        <div
          id={ids.editor}
          {...(sideBySide
            ? {}
            : { role: "tabpanel", "aria-labelledby": ids.editorTab, tabIndex: -1 })}
          style={{
            display: showsEditor ? "block" : "none",
            overflow: "hidden",
            height: "100%",
            minHeight: 0,
            minWidth: 0,
          }}
        >
          {editorMode === "blocks" ? (
            <BlockEditor value={value} onChange={onChange} />
          ) : (
            <MonacoEditor
              height="100%"
              language="markdown"
              value={value}
              onChange={(v) => {
                onChange(v ?? "");
              }}
              theme={MDX_EDITOR_THEME}
              onMount={handleMount}
              beforeMount={handleBefore}
              options={{
                fontSize: 13,
                fontFamily: "JetBrains Mono, Fira Code, monospace",
                fontLigatures: true,
                lineNumbers: "on",
                lineHeight: 21,
                minimap: { enabled: false },
                wordWrap: "on",
                scrollBeyondLastLine: false,
                padding: { top: 14, bottom: 14 },
                renderLineHighlight: "line",
                tabSize: 2,
                overviewRulerLanes: 0,
                renderWhitespace: "none",
                smoothScrolling: true,
                cursorBlinking: "smooth",
                cursorSmoothCaretAnimation: "on",
                suggestOnTriggerCharacters: false,
                quickSuggestions: false,
                folding: false,
                bracketPairColorization: { enabled: true },
                stickyScroll: { enabled: false },
              }}
            />
          )}
        </div>

        {/* The separator: dragged, or moved with the arrow keys once focused */}
        {sideBySide && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Largeur de l'éditeur et de l'aperçu"
            aria-valuemin={SPLIT_MIN}
            aria-valuemax={SPLIT_MAX}
            aria-valuenow={Math.round(splitPct)}
            tabIndex={0}
            title="Glisser pour élargir l'éditeur ou l'aperçu · double-clic : largeur par défaut"
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragging(true);
            }}
            onPointerMove={(event) => {
              if (!dragging || !gridRef.current) return;
              const box = gridRef.current.getBoundingClientRect();
              moveSplit(splitAt(event.clientX, box.left, box.width), false);
            }}
            onPointerUp={(event) => {
              if (!dragging) return;
              event.currentTarget.releasePointerCapture(event.pointerId);
              setDragging(false);
              storeSplit(splitPct);
            }}
            onDoubleClick={() => {
              moveSplit(SPLIT_DEFAULT, true);
            }}
            onKeyDown={(event) => {
              const next =
                event.key === "ArrowLeft"
                  ? splitPct - SPLIT_STEP
                  : event.key === "ArrowRight"
                    ? splitPct + SPLIT_STEP
                    : event.key === "Home"
                      ? SPLIT_MIN
                      : event.key === "End"
                        ? SPLIT_MAX
                        : null;
              if (next === null) return;
              event.preventDefault();
              moveSplit(next, true);
            }}
            style={{
              cursor: "col-resize",
              touchAction: "none",
              background: dragging
                ? "color-mix(in srgb, var(--cosmetic-accent) 35%, transparent)"
                : "transparent",
              borderLeft: `1px solid ${BORDER}`,
              borderRight: `1px solid ${BORDER}`,
              outlineOffset: -2,
            }}
          />
        )}

        {/* Guide / the site's preview / the quick preview. Deaf to the pointer
            while the separator moves: the site's frame would take the drag. */}
        {previewMounted && (
          <div
            id={ids.preview}
            {...(sideBySide
              ? {}
              : { role: "tabpanel", "aria-labelledby": ids.previewTab, tabIndex: -1 })}
            style={{
              display: showsPreview ? "block" : "none",
              height: "100%",
              minWidth: 0,
              minHeight: 0,
              pointerEvents: dragging ? "none" : undefined,
            }}
          >
            {showGuide ? (
              <MdxGuide onInsert={insertAt} />
            ) : sitePreview ? (
              <MdxPreviewFrame
                value={value}
                preview={preview}
                onQuick={() => {
                  setPreviewMode("quick");
                }}
                onProblems={setShown}
              />
            ) : (
              <div
                style={{
                  height: "100%",
                  overflow: "auto",
                  padding: "16px 20px 32px",
                  background: "var(--color-bg-elevated)",
                }}
              >
                <div
                  style={{
                    fontFamily: "var(--font-sans, system-ui, sans-serif)",
                    fontSize: 12,
                    color: "var(--color-text-muted)",
                    marginBottom: 16,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <b style={{ color: "var(--color-text-secondary)", fontWeight: 600 }}>
                    Aperçu rapide
                  </b>
                  <span style={{ marginLeft: "auto" }}>approximation · 350 ms</span>
                  {preview !== undefined && (
                    <PaneButton
                      title="L'aperçu du site : la leçon rendue par le site, avec ses vrais composants"
                      onClick={() => {
                        setPreviewMode("site");
                      }}
                    >
                      Site
                    </PaneButton>
                  )}
                </div>
                <MdxPreview content={quickPreview} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Status bar ────────────────────────────────────────────────── */}
      <div
        className="mdx-editor-status"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "6px 14px",
          background: "var(--color-bg-elevated)",
          borderTop: `1px solid ${BORDER}`,
          fontFamily: "var(--font-sans, system-ui, sans-serif)",
          fontSize: 12,
          color: "var(--color-text-muted)",
          flexShrink: 0,
        }}
      >
        <span>MDX · UTF-8 · LF</span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 14 }}>
          <span>
            <b style={{ color: "var(--color-text-secondary)", fontFamily: MONO }}>{lineCount}</b>{" "}
            lignes
          </span>
          <span>
            <b style={{ color: "var(--color-text-secondary)", fontFamily: MONO }}>{charCount}</b>{" "}
            car.
          </span>
        </span>
      </div>
    </div>
  );
}
