"use client";

import React, { useState, useTransition, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import type { LessonUpdatePreview } from "@cyberlearn/types";
import { useUnsavedChangesGuard } from "@cyberlearn/ui/lesson-studio";
import { offsetOfLine } from "@/lib/text-position";
import {
  validateImportBatchAction,
  importLessonBatchAction,
  updateLessonFromImportAction,
} from "../actions";
import {
  DRAFT_KEPT_WARNING,
  EXAMPLE_MDX,
  MAX_FILES,
  MAX_TOTAL_BYTES,
  readAsBatchFile,
  updateOf,
  withoutKeys,
  writtenSummary,
  type BatchFile,
  type UpdateStep,
} from "./import-types";
import {
  ErrorBanner,
  FileRow,
  MetadataPreview,
  UpdatePanel,
  ValidationPanel,
} from "./import-panels";

export function ImportClient(): React.ReactElement {
  const router = useRouter();
  const [files, setFiles] = useState<BatchFile[]>([]);
  const [selected, setSelected] = useState(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const [batchSummary, setBatchSummary] = useState<string | null>(null);
  const [isValidating, startValidation] = useTransition();
  const [isImporting, startImport] = useTransition();
  const [dragging, setDragging] = useState(false);
  // dragenter and dragleave fire for every child the pointer crosses: the
  // zone is left when as many leaves as enters have been seen.
  const dragDepth = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [view, setView] = useState<"editor" | "diff">("editor");
  const [updates, setUpdates] = useState<Record<string, UpdateStep>>({});

  const current: BatchFile | undefined = files[selected];
  const currentUpdate = updateOf(current);
  const updating = Object.values(updates).some((u) => u.step === "running");
  const busy = isValidating || isImporting || updating;
  // New lessons only: a file that matches a lesson in the database is
  // updated from its own panel, once its differences are read.
  const validCount = files.filter(
    (f) => f.validation?.valid === true && !f.validation.update && f.imported === null,
  ).length;
  const importedCount = files.filter((f) => f.imported !== null).length;
  const showDiff = currentUpdate !== null && view === "diff";

  const addFiles = useCallback(
    async (incoming: FileList) => {
      setBatchSummary(null);

      const list = Array.from(incoming);
      const problems: string[] = [];
      const accepted = list.filter((f) => {
        if (!f.name.endsWith(".mdx")) {
          problems.push(`${f.name} (seuls les .mdx sont acceptés)`);
          return false;
        }
        if (f.size > 512 * 1024) {
          problems.push(`${f.name} (max 500 Ko)`);
          return false;
        }
        return true;
      });

      const settled = await Promise.allSettled(accepted.map(readAsBatchFile));
      const loaded: BatchFile[] = [];
      for (const s of settled) {
        if (s.status === "fulfilled") loaded.push(s.value);
        else
          problems.push(
            `${s.reason instanceof Error ? s.reason.message : "fichier"} (lecture impossible)`,
          );
      }

      // Same name = replace (re-drop of a corrected file), otherwise append.
      const merged = [...files];
      for (const nf of loaded) {
        const at = merged.findIndex((f) => f.name === nf.name);
        if (at >= 0) merged[at] = nf;
        else merged.push(nf);
      }
      const kept = merged.slice(0, MAX_FILES);
      const dropped = merged.slice(MAX_FILES);
      if (dropped.length > 0) {
        problems.push(
          `lot plein (max ${String(MAX_FILES)}), non ajoutés: ${dropped.map((f) => f.name).join(", ")}`,
        );
      }
      const totalBytes = kept.reduce((sum, f) => sum + f.content.length, 0);
      if (totalBytes > MAX_TOTAL_BYTES) {
        problems.push("lot trop volumineux (max 4 Mo au total), retire des fichiers");
      }

      setFiles(kept);
      setUpdates((prev) =>
        withoutKeys(
          prev,
          loaded.map((nf) => nf.name),
        ),
      );
      setFileError(problems.length > 0 ? `Attention : ${problems.join(" · ")}` : null);

      // Select the first newly added file; otherwise keep a valid selection.
      const firstNew = loaded.length > 0 ? kept.findIndex((f) => f.name === loaded[0]?.name) : -1;
      setSelected(firstNew >= 0 ? firstNew : Math.min(selected, Math.max(0, kept.length - 1)));
      setView("editor");
    },
    [files, selected],
  );

  const handleFileDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      if (e.dataTransfer.files.length > 0) void addFiles(e.dataTransfer.files);
    },
    [addFiles],
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) void addFiles(e.target.files);
      e.target.value = "";
    },
    [addFiles],
  );

  /** Puts the editor's cursor on the line an error names, and scrolls it into view. */
  useUnsavedChangesGuard(
    files.some((f) => f.imported === null && f.content.trim() !== ""),
    "Des fichiers MDX n'ont pas encore été importés. Quitter cette page ?",
  );

  const goToLine = useCallback((line: number, column?: number) => {
    setView("editor");
    // After the render that brings the editor back, if the diff was showing.
    requestAnimationFrame(() => {
      const el = editorRef.current;
      if (!el) return;
      const offset = offsetOfLine(el.value, line, column);
      el.focus();
      el.setSelectionRange(offset, offset);
      const lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight) || 20;
      el.scrollTop = Math.max(0, (line - 3) * lineHeight);
    });
  }, []);

  function handleValidate() {
    const toValidate = files.filter((f) => f.imported === null);
    if (toValidate.length === 0) return;
    setFileError(null);
    setBatchSummary(null);
    setUpdates({});
    startValidation(async () => {
      const res = await validateImportBatchAction(
        toValidate.map((f) => ({ name: f.name, content: f.content })),
      );
      if (!Array.isArray(res)) {
        setFileError(res.message);
        return;
      }
      const byName = new Map(res.map((r) => [r.name, r.result]));
      setFiles((prev) =>
        prev.map((f) => {
          const result = byName.get(f.name);
          return result && f.imported === null ? { ...f, validation: result } : f;
        }),
      );
    });
  }

  function handleImport() {
    const toImport = files.filter(
      (f) => f.validation?.valid === true && !f.validation.update && f.imported === null,
    );
    if (toImport.length === 0) return;
    setFileError(null);
    setBatchSummary(null);
    startImport(async () => {
      const res = await importLessonBatchAction(
        toImport.map((f) => ({ name: f.name, content: f.content })),
      );
      if (res.status === "invalid_input") {
        setFileError(res.message);
        return;
      }
      if (res.status === "rate_limited") {
        setFileError(
          `Limite d'import atteinte: ${String(res.remaining)} import${res.remaining > 1 ? "s" : ""} encore possible${res.remaining > 1 ? "s" : ""} cette heure.`,
        );
        return;
      }
      const ok = res.outcomes.filter((o) => o.status === "success").length;
      const ko = res.outcomes.filter((o) => o.status === "validation_error").length;
      const exists = res.outcomes.filter((o) => o.status === "exists").length;
      const skipped = res.outcomes.filter((o) => o.status === "skipped").length;
      const byName = new Map(res.outcomes.map((o) => [o.name, o]));
      setFiles((prev) =>
        prev.map((f) => {
          const outcome = byName.get(f.name);
          if (!outcome) return f;
          if (outcome.status === "success") {
            return {
              ...f,
              imported: { lessonId: outcome.lessonId, warnings: outcome.warnings, updated: false },
            };
          }
          if (outcome.status === "validation_error" || outcome.status === "exists") {
            return { ...f, validation: outcome.result, imported: null };
          }
          return f; // skipped: untouched, retry later
        }),
      );
      setBatchSummary(
        `${String(ok)} leçon${ok > 1 ? "s" : ""} importée${ok > 1 ? "s" : ""} en DRAFT` +
          (ko > 0 ? ` · ${String(ko)} refusée${ko > 1 ? "s" : ""}` : "") +
          (exists > 0 ? ` · ${String(exists)} déjà en base entre-temps (à mettre à jour)` : "") +
          (skipped > 0
            ? ` · ${String(skipped)} non traitée${skipped > 1 ? "s" : ""} (limite)`
            : ""),
      );
    });
  }

  async function confirmUpdate(file: BatchFile, update: LessonUpdatePreview): Promise<void> {
    setUpdates((prev) => ({ ...prev, [file.name]: { step: "running" } }));
    let res: Awaited<ReturnType<typeof updateLessonFromImportAction>>;
    try {
      res = await updateLessonFromImportAction({
        name: file.name,
        content: file.content,
        hash: update.hash,
      });
    } catch {
      setUpdates((prev) => ({
        ...prev,
        [file.name]: { step: "failed", message: "La requête a échoué. Réessaie.", details: [] },
      }));
      return;
    }
    if (res.status === "success") {
      setFiles((prev) =>
        prev.map((f) =>
          f.name === file.name
            ? {
                ...f,
                imported: {
                  lessonId: res.lessonId,
                  warnings: [
                    ...(f.validation?.warnings ?? []),
                    ...(res.draftKept ? [DRAFT_KEPT_WARNING] : []),
                  ],
                  updated: true,
                },
              }
            : f,
        ),
      );
      setUpdates((prev) => withoutKeys(prev, [file.name]));
      setView("editor");
      return;
    }
    const failure =
      res.status === "rate_limited"
        ? {
            message: "Limite d'import atteinte pour cette heure : réessaie plus tard.",
            details: [],
          }
        : res.status === "invalid_input"
          ? { message: res.message, details: [] }
          : {
              message: res.message,
              details: res.errors.map((e) =>
                e.line === undefined && e.field ? `${e.field} : ${e.message}` : e.message,
              ),
            };
    setUpdates((prev) => ({ ...prev, [file.name]: { step: "failed", ...failure } }));
  }

  function handleEditorChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const content = e.target.value;
    const name = current?.name;
    setFiles((prev) =>
      prev.map((f, i) => (i === selected ? { ...f, content, validation: null } : f)),
    );
    if (name !== undefined) {
      setUpdates((prev) => withoutKeys(prev, [name]));
    }
    setBatchSummary(null);
  }

  function removeFile(index: number) {
    const next = files.filter((_, i) => i !== index);
    setFiles(next);
    setSelected((s) => Math.max(0, Math.min(index < s ? s - 1 : s, next.length - 1)));
    setView("editor");
  }

  function newFile(name: string, content: string) {
    if (files.some((f) => f.name === name) || files.length >= MAX_FILES) return;
    setFiles((prev) => [...prev, { name, content, validation: null, imported: null }]);
    setSelected(files.length);
    setView("editor");
  }

  function openPicker() {
    inputRef.current?.click();
  }

  return (
    <div className="import-grid">
      {/* Panel 1 - Drop zone + file list + validation results */}
      <div className="import-files">
        {/* Drop zone: the whole of it opens the picker, by pointer or keyboard. */}
        <div
          role="button"
          tabIndex={0}
          className="import-dropzone"
          data-dragging={dragging ? "true" : undefined}
          aria-label="Ajouter des fichiers .mdx : dépose-les ici, ou appuie sur Entrée pour les choisir"
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            dragDepth.current += 1;
            setDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }}
          onDragLeave={() => {
            dragDepth.current = Math.max(0, dragDepth.current - 1);
            if (dragDepth.current === 0) setDragging(false);
          }}
          onDrop={handleFileDrop}
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            className="import-dropzone-icon"
            aria-hidden="true"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="12" y1="18" x2="12" y2="12" />
            <polyline points="9 15 12 12 15 15" />
          </svg>
          <p className="import-dropzone-text">
            {dragging
              ? "Dépose les fichiers .mdx"
              : files.length === 0
                ? "Glisse un ou plusieurs fichiers .mdx ici"
                : `${String(files.length)} fichier${files.length > 1 ? "s" : ""} dans le lot`}
          </p>
          <span className="import-dropzone-browse" aria-hidden="true">
            Parcourir
          </span>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".mdx"
          multiple
          onChange={handleFileChange}
          tabIndex={-1}
          aria-hidden="true"
          style={{ display: "none" }}
        />

        {fileError && <ErrorBanner message={fileError} />}
        {batchSummary && (
          <div
            style={{
              padding: "12px 14px",
              background: "color-mix(in srgb, var(--a-accent) 6%, transparent)",
              border: "1px solid color-mix(in srgb, var(--a-accent) 30%, transparent)",
              fontSize: 13,
              color: "var(--a-accent)",
            }}
          >
            ✓ {batchSummary}
          </div>
        )}

        {/* File list */}
        {files.length > 0 && (
          <div
            style={{
              border: "1px solid var(--a-border)",
              background: "color-mix(in srgb, var(--a-surface-2) 60%, transparent)",
            }}
          >
            <div
              className="a-meta-label"
              style={{ padding: "10px 12px", borderBottom: "1px solid var(--a-border)" }}
            >
              Lot · {files.length} fichier{files.length > 1 ? "s" : ""}
            </div>
            {files.map((f, i) => (
              <FileRow
                key={f.name}
                file={f}
                active={i === selected}
                onSelect={() => {
                  setSelected(i);
                  setView(updateOf(f) ? "diff" : "editor");
                }}
                onRemove={
                  busy
                    ? undefined
                    : () => {
                        removeFile(i);
                      }
                }
                onOpenEditor={
                  f.imported
                    ? () => {
                        router.push(`/lessons/${f.imported?.lessonId ?? ""}`);
                      }
                    : undefined
                }
              />
            ))}
          </div>
        )}

        {/* Validation status of the SELECTED file */}
        {isValidating && (
          <div
            style={{
              padding: "12px 14px",
              background: "color-mix(in srgb, var(--a-info) 6%, transparent)",
              border: "1px solid color-mix(in srgb, var(--a-info) 20%, transparent)",
              fontSize: 13,
              color: "var(--a-info)",
            }}
          >
            Validation du lot en cours…
          </div>
        )}

        {current?.validation && !current.imported && !isValidating && (
          <ValidationPanel
            result={current.validation}
            onGoTo={goToLine}
            onShowDiff={() => {
              setView("diff");
            }}
          />
        )}

        {current?.imported && (
          <div
            style={{
              padding: "14px 16px",
              background: "color-mix(in srgb, var(--a-accent) 6%, transparent)",
              border: "1px solid color-mix(in srgb, var(--a-accent) 30%, transparent)",
            }}
          >
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: "var(--a-accent)",
                marginBottom: 6,
              }}
            >
              {current.imported.updated ? "✓ Leçon mise à jour" : "✓ Leçon importée en DRAFT"}
            </div>
            {current.imported.warnings.map((w, i) => (
              <div
                key={i}
                style={{
                  fontSize: 12,
                  color: "var(--a-warning)",
                  marginTop: 4,
                }}
              >
                Avertissement : {w}
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                router.push(`/lessons/${current.imported?.lessonId ?? ""}`);
              }}
              className="a-btn a-btn--ghost a-btn--sm"
              style={{ marginTop: 10 }}
            >
              Ouvrir l&apos;éditeur
            </button>
          </div>
        )}

        {/* Actions */}
        <div className="import-actions">
          <button
            type="button"
            onClick={handleValidate}
            disabled={files.length === importedCount || busy}
            className="a-btn a-btn--ghost"
          >
            {isValidating
              ? "Validation…"
              : `Valider le lot${files.length - importedCount > 1 ? ` (${String(files.length - importedCount)})` : ""}`}
          </button>

          <button
            type="button"
            onClick={handleImport}
            disabled={validCount === 0 || busy}
            className={validCount > 0 ? "a-btn a-btn--primary" : "a-btn a-btn--ghost"}
          >
            {isImporting
              ? "Import…"
              : importedCount > 0 && validCount === 0
                ? `${writtenSummary(files)} ✓`
                : `Importer ${String(validCount)} leçon${validCount > 1 ? "s" : ""} en DRAFT`}
          </button>
        </div>
      </div>

      {/* Panel 2 - MDX editor, or the differences with the lesson in the database */}
      <div className="import-editor">
        <div
          style={{
            padding: "10px 16px",
            borderBottom: "1px solid var(--a-border)",
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <span className="a-meta-label">
            {showDiff ? "Différences avec la base" : "Éditeur MDX"}
          </span>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--a-muted)" }}>
            {current?.name ?? "aucun fichier"}
            {current?.imported ? " · écrite (lecture seule)" : ""}
          </span>
          {currentUpdate && (
            <span className="import-view-toggle">
              <button
                type="button"
                aria-pressed={view === "editor"}
                onClick={() => {
                  setView("editor");
                }}
              >
                Fichier
              </button>
              <button
                type="button"
                aria-pressed={view === "diff"}
                onClick={() => {
                  setView("diff");
                }}
              >
                Différences
              </button>
            </span>
          )}
          {files.length === 0 && (
            <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
              <button
                type="button"
                onClick={() => {
                  newFile("nouvelle-lecon.mdx", "");
                }}
                className="a-btn a-btn--ghost a-btn--sm"
              >
                Nouveau fichier
              </button>
              <button
                type="button"
                onClick={() => {
                  newFile("example.mdx", EXAMPLE_MDX);
                }}
                className="a-btn a-btn--ghost a-btn--sm"
              >
                Charger exemple
              </button>
            </span>
          )}
        </div>
        {showDiff && current ? (
          <UpdatePanel
            update={currentUpdate}
            state={updates[current.name] ?? null}
            busy={busy}
            onAsk={() => {
              setUpdates((prev) => ({ ...prev, [current.name]: { step: "confirm" } }));
            }}
            onCancel={() => {
              setUpdates((prev) => withoutKeys(prev, [current.name]));
            }}
            onConfirm={() => void confirmUpdate(current, currentUpdate)}
          />
        ) : (
          <textarea
            ref={editorRef}
            value={current?.content ?? ""}
            onChange={handleEditorChange}
            disabled={current?.imported !== null || busy}
            spellCheck={false}
            aria-label="Contenu du fichier MDX"
            placeholder={`---\nrefCode: CL-LSN-001-V01\nslug: ma-lecon\ntitle: Ma Leçon\n...\n---\n\n# Contenu MDX`}
            style={{
              flex: 1,
              resize: "none",
              background: "transparent",
              border: "none",
              padding: "16px",
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              color: "var(--a-fg-2)",
              lineHeight: 1.7,
            }}
          />
        )}
        <div
          style={{
            padding: "8px 16px",
            borderTop: "1px solid var(--a-border)",
            fontSize: 12,
            color: "var(--a-muted)",
            display: "flex",
            gap: 16,
          }}
        >
          <span>{(current?.content ?? "").split("\n").length} lignes</span>
          <span>{(current?.content ?? "").length} caractères</span>
          <span>{Math.round(((current?.content ?? "").length / 1024) * 10) / 10} Ko</span>
        </div>
      </div>

      {/* Panel 3 - Preview (selected file) */}
      <div className="import-preview">
        <div style={{ padding: "10px 16px", borderBottom: "1px solid var(--a-border)" }}>
          <span className="a-meta-label">Aperçu des métadonnées</span>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "16px" }}>
          {current?.validation?.metadata ? (
            <MetadataPreview metadata={current.validation.metadata} />
          ) : (
            <div
              style={{
                fontSize: 13,
                color: "var(--a-muted)",
                paddingTop: 20,
              }}
            >
              Valide le lot pour voir l&apos;aperçu…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
