"use client";

import React from "react";
import type { Category } from "@cyberlearn/db";
import { NOTE_TRASH_DAYS } from "@cyberlearn/lib/notes/workspace";
import { Btn } from "../dialogs";
import type { WorkspaceView } from "../folder-tree";
import { NoteList } from "../note-list";
import type { SerializedFolder, SerializedIncomingNote, SerializedNote } from "../notes-shared";
import {
  CATEGORIES,
  KINDS,
  SORTS,
  pick,
  type Kind,
  type MovePickerState,
  type Sort,
} from "./notes-workspace-utils";

interface NotesListColumnProps {
  view: WorkspaceView;
  viewTitle: string;
  trashCount: number;
  searchRef: React.RefObject<HTMLInputElement | null>;
  query: string;
  setQuery: (q: string) => void;
  category: "ALL" | Category;
  setCategory: (c: "ALL" | Category) => void;
  kind: Kind;
  setKind: (k: Kind) => void;
  sort: Sort;
  setSort: (s: Sort) => void;
  checked: ReadonlySet<string>;
  setChecked: React.Dispatch<React.SetStateAction<Set<string>>>;
  visible: readonly SerializedNote[];
  live: readonly SerializedNote[];
  folders: readonly SerializedFolder[];
  incoming: readonly SerializedIncomingNote[];
  selectedId: string | null;
  now: number | null;
  onEmptyTrash: () => void;
  onRestoreNotes: (ids: string[]) => Promise<void>;
  onPurgeNotes: (ids: string[]) => void;
  onMovePicker: (state: MovePickerState) => void;
  onExportZip: (folderId: string | null, subset: readonly SerializedNote[], label: string) => void;
  onTrashNotes: (ids: string[]) => Promise<void>;
  onOpenNote: (id: string) => void;
  onCheck: (id: string, mode: "toggle" | "range") => void;
  onNoteMenu: (point: { x: number; y: number }, anchor: HTMLElement, note: SerializedNote) => void;
  onCreateNote: () => void;
  onReadIncoming: (note: SerializedIncomingNote) => void;
}

export function NotesListColumn({
  view,
  viewTitle,
  trashCount,
  searchRef,
  query,
  setQuery,
  category,
  setCategory,
  kind,
  setKind,
  sort,
  setSort,
  checked,
  setChecked,
  visible,
  live,
  folders,
  incoming,
  selectedId,
  now,
  onEmptyTrash,
  onRestoreNotes,
  onPurgeNotes,
  onMovePicker,
  onExportZip,
  onTrashNotes,
  onOpenNote,
  onCheck,
  onNoteMenu,
  onCreateNote,
  onReadIncoming,
}: NotesListColumnProps): React.JSX.Element {
  const checkedIds = [...checked];

  const listEmpty =
    view.kind === "trash" ? (
      <p>
        La corbeille est vide. Une note supprimée y reste {NOTE_TRASH_DAYS} jours avant d&apos;être
        effacée.
      </p>
    ) : query || category !== "ALL" || kind !== "any" ? (
      <p>Aucune note ne correspond à ta recherche.</p>
    ) : (
      <div>
        <p>
          {view.kind === "folder"
            ? "Ce dossier est vide. Glisse des notes dessus, ou crées-en une ici."
            : "Aucune note ici pour l'instant."}
        </p>
        <Btn variant="primary" onClick={onCreateNote}>
          + Nouvelle note
        </Btn>
      </div>
    );

  return (
    <section className="nw-col nw-col--list" aria-label={viewTitle}>
      <div className="nw-list__head">
        <h2>{viewTitle}</h2>
        {view.kind === "trash" && trashCount > 0 ? (
          <Btn
            variant="quiet"
            className="nw-btn nw-btn--quiet nw-btn--danger-text"
            onClick={onEmptyTrash}
          >
            Vider
          </Btn>
        ) : null}
      </div>
      {view.kind !== "received" ? (
        <div className="nw-filters">
          <input
            ref={searchRef}
            type="search"
            className="nw-search"
            placeholder="Chercher dans mes notes… ( / )"
            aria-label="Chercher dans mes notes"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
          />
          <div className="nw-filters__row">
            <select
              aria-label="Catégorie"
              value={category}
              onChange={(e) => {
                setCategory(pick(CATEGORIES, e.target.value, "ALL"));
              }}
            >
              <option value="ALL">Toutes catégories</option>
              <option value="CYBERSEC">Cybersec</option>
              <option value="DEV">Dev</option>
              <option value="NETWORK">Réseau</option>
            </select>
            <select
              aria-label="Type de note"
              value={kind}
              onChange={(e) => {
                setKind(pick(KINDS, e.target.value, "any"));
              }}
            >
              <option value="any">Toutes</option>
              <option value="lesson">Liées à une leçon</option>
              <option value="free">Libres</option>
            </select>
            <select
              aria-label="Trier"
              value={sort}
              onChange={(e) => {
                setSort(pick(SORTS, e.target.value, "updated"));
              }}
            >
              <option value="updated">Modifiées récemment</option>
              <option value="created">Créées récemment</option>
              <option value="title">Titre (A→Z)</option>
            </select>
          </div>
        </div>
      ) : null}

      {checked.size > 0 ? (
        <div className="nw-bulk" role="toolbar" aria-label="Notes sélectionnées">
          <span>
            {checked.size} sélectionnée{checked.size > 1 ? "s" : ""}
          </span>
          {view.kind === "trash" ? (
            <>
              <Btn variant="quiet" onClick={() => void onRestoreNotes(checkedIds)}>
                Restaurer
              </Btn>
              <Btn
                variant="quiet"
                className="nw-btn nw-btn--quiet nw-btn--danger-text"
                onClick={() => {
                  onPurgeNotes(checkedIds);
                }}
              >
                Supprimer
              </Btn>
            </>
          ) : (
            <>
              <Btn
                variant="quiet"
                onClick={() => {
                  onMovePicker({ kind: "notes", ids: checkedIds, current: null });
                }}
              >
                Déplacer
              </Btn>
              <Btn
                variant="quiet"
                onClick={() => {
                  onExportZip(
                    null,
                    live.filter((n) => checked.has(n.id)),
                    "Sélection",
                  );
                }}
              >
                .zip
              </Btn>
              <Btn
                variant="quiet"
                className="nw-btn nw-btn--quiet nw-btn--danger-text"
                onClick={() => void onTrashNotes(checkedIds)}
              >
                Corbeille
              </Btn>
            </>
          )}
          <Btn
            variant="quiet"
            onClick={() => {
              setChecked(new Set());
            }}
            aria-label="Tout désélectionner"
          >
            ×
          </Btn>
        </div>
      ) : visible.length > 1 && view.kind !== "received" ? (
        <button
          type="button"
          className="nw-select-all"
          onClick={() => {
            setChecked(new Set(visible.map((n) => n.id)));
          }}
        >
          Tout sélectionner
        </button>
      ) : null}

      {view.kind === "received" ? (
        incoming.length === 0 ? (
          <div className="nw-list__empty">
            <p>Personne ne t&apos;a encore partagé de note.</p>
          </div>
        ) : (
          <ul className="nw-list" aria-label="Notes reçues">
            {incoming.map((n) => (
              <li key={n.id} className="nw-row">
                <button
                  type="button"
                  className="nw-row__open"
                  onClick={() => {
                    onReadIncoming(n);
                  }}
                >
                  <span className="nw-row__top">
                    <span className="nw-row__title">{n.title}</span>
                  </span>
                  <span className="nw-row__meta">
                    <span className="nw-accent">de {n.authorName}</span>
                    {n.lessonTitle ? <span className="nw-row__path">{n.lessonTitle}</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <NoteList
          notes={visible}
          folders={folders}
          selectedId={selectedId}
          checked={checked}
          now={now}
          trash={view.kind === "trash"}
          trashDays={NOTE_TRASH_DAYS}
          onOpen={onOpenNote}
          onCheck={onCheck}
          onMenu={onNoteMenu}
          empty={listEmpty}
        />
      )}
    </section>
  );
}
