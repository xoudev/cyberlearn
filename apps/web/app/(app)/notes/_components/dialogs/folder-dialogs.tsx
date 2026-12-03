"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { ModalShell } from "@cyberlearn/ui";
import {
  folderDescendants,
  NOTE_FOLDER_NAME_MAX,
  parentMap,
} from "@cyberlearn/lib/notes/workspace";
import { CATEGORY_META, isContentCategory } from "@cyberlearn/lib/content/vocabulary";
import { searchLessonsForNoteAction } from "../../_actions/note-actions";
import { FolderGlyph } from "../folder-icons";
import {
  FOLDER_DEFAULT_COLOR,
  FOLDER_DEFAULT_ICON,
  FOLDER_ICON_LABELS,
  FOLDER_ICON_NAMES,
  FOLDER_PALETTE,
  type FolderIconName,
  type SerializedFolder,
} from "../notes-shared";
import { Btn, flattenFolders } from "./dialog-shared";

export interface FolderDraft {
  name: string;
  color: string | null;
  icon: FolderIconName;
  parentId: string | null;
}

export const EMPTY_FOLDER_DRAFT: FolderDraft = {
  name: "",
  color: FOLDER_PALETTE[0] ?? null,
  icon: FOLDER_DEFAULT_ICON,
  parentId: null,
};

export function FolderDialog({
  open,
  mode,
  initial,
  folders,
  onSubmit,
  onClose,
}: {
  open: boolean;
  mode: "create" | "edit";
  initial: FolderDraft;
  folders: readonly SerializedFolder[];
  onSubmit: (draft: FolderDraft) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [draft, setDraft] = useState<FolderDraft>(initial);
  const nameId = useId();
  const parentId = useId();
  useEffect(() => {
    if (open) setDraft(initial);
    // Reset only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const flat = useMemo(() => flattenFolders(folders), [folders]);
  const submit = (): void => {
    const name = draft.name.trim();
    if (!name) return;
    onSubmit({ ...draft, name });
    onClose();
  };
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      eyebrow="Dossier"
      title={mode === "create" ? "Nouveau dossier" : "Modifier le dossier"}
      maxWidth={560}
      className="notes-workspace nw-dialog"
      actions={
        <>
          <Btn onClick={onClose}>Annuler</Btn>
          <Btn variant="primary" onClick={submit} disabled={!draft.name.trim()}>
            {mode === "create" ? "Créer" : "Enregistrer"}
          </Btn>
        </>
      }
    >
      <form
        className="nw-dialog__body nw-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label htmlFor={nameId}>Nom</label>
        <input
          id={nameId}
          autoFocus
          maxLength={NOTE_FOLDER_NAME_MAX}
          value={draft.name}
          onChange={(e) => {
            setDraft({ ...draft, name: e.target.value });
          }}
          placeholder="Réseau, Pentest web, Révisions…"
        />
        {mode === "create" ? (
          <>
            <label htmlFor={parentId}>Dans</label>
            <select
              id={parentId}
              value={draft.parentId ?? ""}
              onChange={(e) => {
                setDraft({ ...draft, parentId: e.target.value || null });
              }}
            >
              <option value="">Racine du bloc-notes</option>
              {flat.map(({ folder, depth }) => (
                <option key={folder.id} value={folder.id}>
                  {`${"   ".repeat(depth)}${depth > 0 ? "└ " : ""}${folder.name}`}
                </option>
              ))}
            </select>
          </>
        ) : null}
        <span className="nw-form__label">Couleur</span>
        <div className="nw-swatches" role="radiogroup" aria-label="Couleur du dossier">
          {[null, ...FOLDER_PALETTE].map((c) => (
            <button
              key={c ?? "none"}
              type="button"
              role="radio"
              aria-checked={draft.color === c}
              aria-label={c ?? "Sans couleur"}
              className="nw-swatch"
              style={{ background: c ?? "transparent" }}
              onClick={() => {
                setDraft({ ...draft, color: c });
              }}
            >
              {c === null ? "∅" : null}
            </button>
          ))}
        </div>
        <span className="nw-form__label">Icône</span>
        <div className="nw-swatches" role="radiogroup" aria-label="Icône du dossier">
          {FOLDER_ICON_NAMES.map((icon) => (
            <button
              key={icon}
              type="button"
              role="radio"
              aria-checked={draft.icon === icon}
              aria-label={FOLDER_ICON_LABELS[icon]}
              title={FOLDER_ICON_LABELS[icon]}
              className="nw-swatch"
              onClick={() => {
                setDraft({ ...draft, icon });
              }}
            >
              <FolderGlyph name={icon} color={draft.color ?? FOLDER_DEFAULT_COLOR} size={20} />
            </button>
          ))}
        </div>
      </form>
    </ModalShell>
  );
}

export function FolderPickerDialog({
  open,
  title,
  folders,
  movingFolderId = null,
  current,
  onPick,
  onClose,
}: {
  open: boolean;
  title: string;
  folders: readonly SerializedFolder[];
  movingFolderId?: string | null;
  current: string | null;
  onPick: (folderId: string | null) => void;
  onClose: () => void;
}): React.JSX.Element {
  const flat = useMemo(() => flattenFolders(folders), [folders]);
  const blocked = useMemo(() => {
    if (!movingFolderId) return new Set<string>();
    return new Set([movingFolderId, ...folderDescendants(parentMap(folders), movingFolderId)]);
  }, [folders, movingFolderId]);
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      eyebrow="Ranger"
      title={title}
      maxWidth={520}
      className="notes-workspace nw-dialog"
    >
      <ul className="nw-picker" role="listbox" aria-label="Destination">
        <li>
          <button
            type="button"
            role="option"
            aria-selected={current === null}
            disabled={current === null}
            onClick={() => {
              onPick(null);
              onClose();
            }}
          >
            <span className="nw-picker__root">⌂</span> Racine du bloc-notes
          </button>
        </li>
        {flat.map(({ folder, depth }) => (
          <li key={folder.id}>
            <button
              type="button"
              role="option"
              aria-selected={current === folder.id}
              disabled={current === folder.id || blocked.has(folder.id)}
              style={{ paddingLeft: 14 + depth * 18 }}
              onClick={() => {
                onPick(folder.id);
                onClose();
              }}
            >
              <FolderGlyph
                name={folder.icon}
                color={folder.color ?? FOLDER_DEFAULT_COLOR}
                size={16}
              />
              {folder.name}
            </button>
          </li>
        ))}
      </ul>
    </ModalShell>
  );
}

export interface LessonChoice {
  id: string;
  slug: string;
  title: string;
  category: string;
}

export function LessonPickerDialog({
  open,
  onPick,
  onClose,
}: {
  open: boolean;
  onPick: (lesson: LessonChoice) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<LessonChoice[] | null>(null);
  const [searching, setSearching] = useState(false);
  const inputId = useId();
  useEffect(() => {
    if (!open) return;
    let live = true;
    setSearching(true);
    const t = window.setTimeout(() => {
      void searchLessonsForNoteAction({ q })
        .then((rows) => {
          if (live) setResults(rows);
        })
        .finally(() => {
          if (live) setSearching(false);
        });
    }, 180);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [q, open]);
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      eyebrow="Rattacher"
      title="Rattacher à une leçon"
      maxWidth={600}
      className="notes-workspace nw-dialog"
    >
      <div className="nw-dialog__body nw-form">
        <label htmlFor={inputId}>Chercher une leçon</label>
        <input
          id={inputId}
          type="search"
          autoFocus
          value={q}
          maxLength={100}
          onChange={(e) => {
            setQ(e.target.value);
          }}
          placeholder="Injection SQL, modèle OSI…"
        />
        <ul className="nw-picker" aria-live="polite" aria-busy={searching}>
          {results === null || (searching && results.length === 0) ? (
            <li className="nw-muted">Recherche…</li>
          ) : null}
          {!searching && results?.length === 0 ? (
            <li className="nw-muted">Aucune leçon trouvée.</li>
          ) : null}
          {results?.map((lesson) => {
            const meta = isContentCategory(lesson.category) ? CATEGORY_META[lesson.category] : null;
            return (
              <li key={lesson.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(lesson);
                  }}
                >
                  <span
                    className="nw-dot"
                    style={{ background: meta?.color ?? "#888" }}
                    aria-hidden="true"
                  />
                  {lesson.title}
                  <span className="nw-muted nw-picker__meta">{meta?.short ?? ""}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </ModalShell>
  );
}
