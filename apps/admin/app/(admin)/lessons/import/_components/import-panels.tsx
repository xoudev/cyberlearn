"use client";

import React from "react";
import Link from "next/link";
import type {
  ImportValidationError,
  ImportValidationResult,
  LessonUpdatePreview,
} from "@cyberlearn/types";
import {
  changedLines,
  DiffHunks,
  FieldChanges,
  LessonUpdateNotes,
  lineCounts,
} from "../../_components/lesson-diff";
import {
  isUnchanged,
  STATUS_LABEL,
  updateOf,
  type BatchFile,
  type UpdateStep,
} from "./import-types";

export function FileRow({
  file,
  active,
  onSelect,
  onRemove,
  onOpenEditor,
}: {
  file: BatchFile;
  active: boolean;
  onSelect: () => void;
  onRemove?: (() => void) | undefined;
  onOpenEditor?: (() => void) | undefined;
}): React.ReactElement {
  const update = updateOf(file);
  const status = file.imported
    ? { color: "var(--a-accent)", label: file.imported.updated ? "mise à jour" : "importée" }
    : file.validation === null
      ? { color: "var(--a-muted)", label: "à valider" }
      : update
        ? isUnchanged(update)
          ? { color: "var(--a-muted)", label: "identique" }
          : { color: "var(--a-warning)", label: "à mettre à jour" }
        : file.validation.valid
          ? {
              color: "var(--a-accent)",
              label:
                file.validation.warnings.length > 0
                  ? `valide · ${String(file.validation.warnings.length)} avert.`
                  : "valide",
            }
          : {
              color: "var(--a-danger)",
              label: `${String(file.validation.errors.length)} erreur${file.validation.errors.length > 1 ? "s" : ""}`,
            };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        borderBottom: "1px solid color-mix(in srgb, var(--a-border) 70%, transparent)",
        background: active ? "color-mix(in srgb, var(--a-info) 7%, transparent)" : "transparent",
      }}
    >
      <button
        type="button"
        onClick={onSelect}
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          alignItems: "center",
          gap: 10,
          minHeight: 44,
          padding: "8px 4px 8px 12px",
          background: "none",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            background: status.color,
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            color: active ? "var(--a-fg)" : "var(--a-fg-2)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            flex: 1,
          }}
        >
          {file.name}
        </span>
        <span
          style={{
            fontSize: 12,
            color: status.color,
            whiteSpace: "nowrap",
          }}
        >
          {status.label}
        </span>
      </button>
      {onOpenEditor && (
        <button
          type="button"
          onClick={onOpenEditor}
          title="Ouvrir dans l'éditeur de leçon"
          style={{
            fontSize: 14,
            color: "var(--a-accent)",
            background: "none",
            border: "none",
            cursor: "pointer",
            minWidth: 44,
            minHeight: 44,
            flexShrink: 0,
          }}
        >
          →
        </button>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          title="Retirer du lot"
          style={{
            fontSize: 14,
            color: "var(--a-muted)",
            background: "none",
            border: "none",
            cursor: "pointer",
            minWidth: 44,
            minHeight: 44,
            flexShrink: 0,
          }}
        >
          ✕
        </button>
      )}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }): React.ReactElement {
  return (
    <div
      style={{
        padding: "12px 14px",
        background: "color-mix(in srgb, var(--a-danger) 6%, transparent)",
        border: "1px solid color-mix(in srgb, var(--a-danger) 30%, transparent)",
        fontSize: 13,
        color: "var(--a-danger)",
      }}
    >
      {message}
    </div>
  );
}

function ErrorItem({
  error,
  onGoTo,
}: {
  error: ImportValidationError;
  onGoTo: (line: number, column?: number) => void;
}): React.ReactElement {
  const { line, column } = error;
  return (
    <div style={{ padding: "6px 14px", display: "flex", gap: 8, alignItems: "flex-start" }}>
      <span
        style={{
          fontSize: 12,
          color: "var(--a-danger)",
          marginTop: 1,
        }}
      >
        ✕
      </span>
      <div>
        {(error.field !== undefined || line !== undefined) && (
          <span className="import-error-place">
            {error.field}
            {line !== undefined ? (
              <button
                type="button"
                onClick={() => {
                  onGoTo(line, column);
                }}
                title="Placer le curseur de l'éditeur sur cette ligne"
              >
                ligne {line}
              </button>
            ) : null}
          </span>
        )}
        <span style={{ fontSize: 12, color: "var(--a-fg-2)" }}>{error.message}</span>
      </div>
    </div>
  );
}

export function ValidationPanel({
  result,
  onGoTo,
  onShowDiff,
}: {
  result: ImportValidationResult;
  onGoTo: (line: number, column?: number) => void;
  onShowDiff: () => void;
}): React.ReactElement {
  const update = result.valid ? (result.update ?? null) : null;
  const tone = !result.valid
    ? "var(--a-danger)"
    : update && !isUnchanged(update)
      ? "var(--a-warning)"
      : "var(--a-accent)";
  const label = !result.valid
    ? `${String(result.errors.length)} erreur${result.errors.length > 1 ? "s" : ""}`
    : update
      ? isUnchanged(update)
        ? "Identique à la base"
        : "Leçon existante · à mettre à jour"
      : "Valide";
  return (
    <div
      style={{
        background: "color-mix(in srgb, var(--a-surface-2) 60%, transparent)",
        border: `1px solid color-mix(in srgb, ${tone} 30%, transparent)`,
      }}
    >
      <div
        style={{
          padding: "10px 14px",
          borderBottom: "1px solid var(--a-border)",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            background: tone,
            display: "inline-block",
          }}
        />
        <span
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: tone,
          }}
        >
          {label}
        </span>
      </div>

      {update && (
        <div className="import-update-summary">
          <p>
            {update.refCode} est déjà en base (« {update.title} »,{" "}
            {STATUS_LABEL[update.status] ?? update.status}).{" "}
            {isUnchanged(update)
              ? "Le fichier ne change rien."
              : `Le fichier change ${String(update.fields.length)} champ${update.fields.length > 1 ? "s" : ""} et ${changedLines(update)} du contenu.`}
          </p>
          {!isUnchanged(update) && (
            <button type="button" className="a-btn a-btn--ghost a-btn--sm" onClick={onShowDiff}>
              Voir les différences
            </button>
          )}
        </div>
      )}

      {result.errors.length > 0 && (
        <div style={{ padding: "8px 0" }}>
          {result.errors.map((e, i) => (
            <ErrorItem key={i} error={e} onGoTo={onGoTo} />
          ))}
        </div>
      )}

      {result.warnings.length > 0 && (
        <div style={{ padding: "8px 0", borderTop: "1px solid var(--a-border)" }}>
          {result.warnings.map((w, i) => (
            <div
              key={i}
              style={{
                padding: "5px 14px",
                fontSize: 12,
                color: "var(--a-warning)",
                display: "flex",
                gap: 6,
              }}
            >
              <span>[!]</span>
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * What the file would write over the lesson that holds its refCode, with the
 * button that does it: a confirmation first, which says what stays as it is.
 */
export function UpdatePanel({
  update,
  state,
  busy,
  onAsk,
  onCancel,
  onConfirm,
}: {
  update: LessonUpdatePreview;
  state: UpdateStep | null;
  busy: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}): React.ReactElement {
  const unchanged = isUnchanged(update);
  return (
    <div className="import-update">
      <div className="a-sync-card-title">
        <div className="a-sync-meta">
          <span className="a-sync-ref">{update.refCode}</span>
          <span className="a-sync-ref">{STATUS_LABEL[update.status] ?? update.status}</span>
        </div>
        <Link href={`/lessons/${update.lessonId}`} className="a-sync-name">
          {update.title}
        </Link>
        <div className="a-sync-file">Leçon en base · {lineCounts(update)}</div>
      </div>

      {unchanged ? (
        <p className="a-sync-warn" data-tone="info">
          Le fichier est identique à la leçon en base : rien à mettre à jour.
        </p>
      ) : (
        <>
          <LessonUpdateNotes update={update} />
          <FieldChanges fields={update.fields} />

          {state?.step === "confirm" ? (
            <div className="a-sync-confirm">
              <p>
                « {update.title} » sera réécrite avec ce fichier : {update.fields.length} champ
                {update.fields.length > 1 ? "s" : ""} et {changedLines(update)} du contenu changent.{" "}
                {update.status === "PUBLISHED"
                  ? "Elle est publiée : le site et l'app afficheront ce contenu dès la mise à jour."
                  : "Son statut ne change pas."}{" "}
                Le slug et l&apos;image de couverture restent ceux de la leçon.
              </p>
              <div className="a-head-actions">
                <button type="button" className="a-btn a-btn--primary" onClick={onConfirm}>
                  Confirmer la mise à jour
                </button>
                <button type="button" className="a-btn a-btn--ghost" onClick={onCancel}>
                  Annuler
                </button>
              </div>
            </div>
          ) : (
            <div>
              <button
                type="button"
                className="a-btn a-btn--primary"
                disabled={busy}
                onClick={onAsk}
              >
                {state?.step === "running" ? "Mise à jour…" : "Mettre à jour"}
              </button>
            </div>
          )}
          {state?.step === "failed" ? (
            <ul className="a-sync-failures" role="alert">
              <li>
                {state.message}
                {state.details.length > 0 ? (
                  <ul>
                    {state.details.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                ) : null}
              </li>
            </ul>
          ) : null}

          {update.hunks.length > 0 ? <DiffHunks hunks={update.hunks} /> : null}
        </>
      )}
    </div>
  );
}

export function MetadataPreview({
  metadata,
}: {
  metadata: NonNullable<ImportValidationResult["metadata"]>;
}): React.ReactElement {
  const rows: [string, string][] = [
    ["refCode", metadata.refCode],
    ["slug", metadata.slug],
    ["title", metadata.title],
    ["description", metadata.description],
    ["category", metadata.category],
    ["difficulty", metadata.difficulty],
    ["estimatedMinutes", `${String(metadata.estimatedMinutes)} min`],
    ["xpReward", `${String(metadata.xpReward)} XP`],
    ["coverImageUrl", metadata.coverImageUrl ?? "null"],
    ["prerequisites", metadata.prerequisites.length > 0 ? metadata.prerequisites.join(", ") : "-"],
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="a-meta-label" style={{ marginBottom: 4 }}>
        Métadonnées extraites
      </div>
      {rows.map(([key, value]) => (
        <div key={key}>
          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 11,
              color: "var(--a-muted)",
              marginBottom: 2,
            }}
          >
            {key}
          </div>
          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              color: "var(--a-fg-2)",
              background: "var(--a-surface-2)",
              border: "1px solid var(--a-border)",
              padding: "5px 10px",
              wordBreak: "break-word",
            }}
          >
            {value}
          </div>
        </div>
      ))}
    </div>
  );
}
