"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { ModalShell } from "@cyberlearn/ui";
import { toast } from "sonner";
import { NOTE_IMPORT_LIMITS } from "@cyberlearn/lib/notes/workspace";
import {
  importBatches,
  ImportError,
  readImportFile,
  type ImportReading,
} from "@/lib/notes/import-file";
import { importNotesAction } from "../../_actions/import-actions";
import type { SerializedFolder } from "../notes-shared";
import { Btn, flattenFolders } from "./dialog-shared";

export function ImportDialog({
  open,
  folders,
  defaultFolderId,
  onDone,
  onClose,
}: {
  open: boolean;
  folders: readonly SerializedFolder[];
  defaultFolderId: string | null;
  onDone: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const [reading, setReading] = useState<ImportReading | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(defaultFolderId);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileId = useId();
  const targetId = useId();
  const flat = useMemo(() => flattenFolders(folders), [folders]);

  useEffect(() => {
    if (open) {
      setReading(null);
      setError(null);
      setFileName("");
      setTarget(defaultFolderId);
      setProgress(0);
    }
  }, [open, defaultFolderId]);

  const pick = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setError(null);
    setReading(null);
    setFileName(file.name);
    try {
      setReading(await readImportFile(file));
    } catch (err) {
      setError(err instanceof ImportError ? err.message : "Fichier illisible.");
    }
  };

  const folderCount = useMemo(() => {
    const set = new Set<string>();
    for (const n of reading?.notes ?? []) {
      n.folders.forEach((_, i) => set.add(n.folders.slice(0, i + 1).join("/")));
    }
    return set.size;
  }, [reading]);

  const run = async (): Promise<void> => {
    if (!reading || reading.notes.length === 0) return;
    setBusy(true);
    const batches = importBatches(reading.notes);
    let created = 0;
    let flattened = 0;
    for (const [i, batch] of batches.entries()) {
      const res = await importNotesAction({ targetFolderId: target, notes: batch, first: i === 0 });
      if (!res.ok) {
        setBusy(false);
        setError(
          created > 0 ? `${res.error} (${String(created)} notes déjà importées.)` : res.error,
        );
        if (created > 0) onDone();
        return;
      }
      created += res.created;
      flattened += res.flattened;
      setProgress(Math.round(((i + 1) / batches.length) * 100));
    }
    setBusy(false);
    toast.success(
      `${String(created)} note${created > 1 ? "s" : ""} importée${created > 1 ? "s" : ""}` +
        (flattened > 0
          ? ` (${String(flattened)} rangée${flattened > 1 ? "s" : ""} plus haut : dossiers trop profonds)`
          : ""),
    );
    onDone();
    onClose();
  };

  return (
    <ModalShell
      open={open}
      onClose={busy ? () => undefined : onClose}
      dismissable={!busy}
      eyebrow="Importer"
      title="Importer des notes"
      maxWidth={620}
      className="notes-workspace nw-dialog"
      actions={
        <>
          <Btn onClick={onClose} disabled={busy}>
            Annuler
          </Btn>
          <Btn
            variant="primary"
            disabled={busy || !reading || reading.notes.length === 0}
            onClick={() => {
              void run();
            }}
          >
            {busy ? `Import… ${String(progress)} %` : "Importer"}
          </Btn>
        </>
      }
    >
      <div className="nw-dialog__body nw-form">
        <p className="nw-help">
          Un fichier <code>.md</code> ou <code>.txt</code>, ou un <code>.zip</code> de notes : ses
          dossiers deviennent des dossiers. {String(NOTE_IMPORT_LIMITS.notes)} notes et 5 Mo au
          plus, texte UTF-8 uniquement. Rien n&apos;est exécuté : seules les notes en texte sont
          lues.
        </p>
        <label htmlFor={fileId} className="nw-drop">
          <input
            id={fileId}
            type="file"
            accept=".md,.markdown,.txt,.zip,text/markdown,text/plain,application/zip"
            onChange={(e) => {
              void pick(e.target.files?.[0]);
            }}
            disabled={busy}
          />
          <span>{fileName || "Choisir un fichier…"}</span>
        </label>
        {error ? (
          <p className="nw-error" role="alert">
            {error}
          </p>
        ) : null}
        {reading ? (
          <div className="nw-import-summary" aria-live="polite">
            <p>
              <strong>{reading.notes.length}</strong> note{reading.notes.length > 1 ? "s" : ""}
              {folderCount > 0 ? (
                <>
                  {" "}
                  dans <strong>{folderCount}</strong> dossier{folderCount > 1 ? "s" : ""}
                </>
              ) : null}
              {reading.skipped.length > 0
                ? `, ${String(reading.skipped.length)} fichier(s) ignoré(s)`
                : ""}
              .
            </p>
            {reading.skipped.length > 0 ? (
              <details>
                <summary>Fichiers ignorés</summary>
                <ul>
                  {reading.skipped.slice(0, 50).map((s) => (
                    <li key={s.name}>
                      <code>{s.name}</code> : {s.reason}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
            <label htmlFor={targetId}>Importer dans</label>
            <select
              id={targetId}
              value={target ?? ""}
              onChange={(e) => {
                setTarget(e.target.value || null);
              }}
              disabled={busy}
            >
              <option value="">Racine du bloc-notes</option>
              {flat.map(({ folder, depth }) => (
                <option key={folder.id} value={folder.id}>
                  {`${"   ".repeat(depth)}${depth > 0 ? "└ " : ""}${folder.name}`}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}
