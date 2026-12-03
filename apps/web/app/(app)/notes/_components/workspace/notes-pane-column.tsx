"use client";

import React from "react";
import { RichNote } from "@/lib/markdown/render-rich-note";
import { Btn } from "../dialogs";
import { NotePane } from "../note-pane";
import type { SerializedFolder, SerializedNote } from "../notes-shared";

interface NotesPaneColumnProps {
  selected: SerializedNote | null;
  folders: readonly SerializedFolder[];
  linkTargets: readonly string[];
  backlinks: readonly SerializedNote[];
  narrow: boolean;
  wide: boolean;
  resolveLink: (target: string) => string | null;
  onOpenLink: (target: string) => void;
  onCreateLink: (target: string) => void;
  onOpenNote: (id: string) => void;
  onSaved: (id: string, patch: Partial<SerializedNote>) => void;
  onRename: (noteId: string, title: string) => Promise<boolean>;
  onPin: (note: SerializedNote) => void;
  onMove: (note: SerializedNote) => void;
  onAttach: (note: SerializedNote) => void;
  onDetach: (note: SerializedNote) => void;
  onTrash: (note: SerializedNote) => void;
  onShare: (note: SerializedNote) => void;
  onExport: (note: SerializedNote, format: "md" | "pdf") => void;
  onCardsChanged: () => void;
  onCloseSelected: () => void;
  onToggleWide: () => void;
  onRestoreSelected: (id: string) => void;
  onPurgeSelected: (id: string) => void;
  onCreateNote: () => void;
}

export function NotesPaneColumn({
  selected,
  folders,
  linkTargets,
  backlinks,
  narrow,
  wide,
  resolveLink,
  onOpenLink,
  onCreateLink,
  onOpenNote,
  onSaved,
  onRename,
  onPin,
  onMove,
  onAttach,
  onDetach,
  onTrash,
  onShare,
  onExport,
  onCardsChanged,
  onCloseSelected,
  onToggleWide,
  onRestoreSelected,
  onPurgeSelected,
  onCreateNote,
}: NotesPaneColumnProps): React.JSX.Element {
  return (
    <section className="nw-col nw-col--pane">
      {selected?.deletedAt === null ? (
        <NotePane
          key={selected.id}
          note={selected}
          folders={folders}
          linkTargets={linkTargets}
          backlinks={backlinks}
          resolveLink={resolveLink}
          onOpenLink={onOpenLink}
          onCreateLink={onCreateLink}
          onOpenNote={onOpenNote}
          onSaved={onSaved}
          onRename={onRename}
          onPin={onPin}
          onMove={onMove}
          onAttach={onAttach}
          onDetach={onDetach}
          onTrash={onTrash}
          onShare={onShare}
          onExport={onExport}
          onCardsChanged={onCardsChanged}
          onBack={narrow ? onCloseSelected : undefined}
          wide={wide}
          onToggleWide={narrow ? undefined : onToggleWide}
        />
      ) : selected?.deletedAt ? (
        <article className="nw-pane nw-pane--trash">
          {narrow ? (
            <button type="button" className="nw-pane__back" onClick={onCloseSelected}>
              ← Corbeille
            </button>
          ) : null}
          <p className="nw-kicker">Dans la corbeille</p>
          <h2 className="nw-pane__title nw-pane__title--static">{selected.title}</h2>
          <div className="nw-pane__actions">
            <Btn
              variant="primary"
              onClick={() => {
                onRestoreSelected(selected.id);
              }}
            >
              Restaurer
            </Btn>
            <Btn
              variant="danger"
              onClick={() => {
                onPurgeSelected(selected.id);
              }}
            >
              Supprimer définitivement
            </Btn>
          </div>
          <div className="nw-pane__readonly">
            {/* Read only: a note in the trash is restored before it is edited. */}
            <RichNote markdown={selected.content} />
          </div>
        </article>
      ) : (
        <div className="nw-pane nw-pane--empty">
          <p className="nw-kicker">Bloc-notes</p>
          <h2>Ouvre une note, ou commence-en une.</h2>
          <ul className="nw-tips">
            <li>
              <code>[[Titre]]</code> relie deux notes ; la note citée liste celles qui mènent à
              elle.
            </li>
            <li>
              <code>question :: réponse</code> devient une carte de révision.
            </li>
            <li>
              <code>[texte]{"{rouge}"}</code> colore, <code>==texte==</code> surligne,{" "}
              <code>&gt; [!astuce]</code> encadre.
            </li>
            <li>Glisse une note sur un dossier pour la ranger ; clic droit pour tout le reste.</li>
          </ul>
          <Btn variant="primary" onClick={onCreateNote}>
            + Nouvelle note
          </Btn>
        </div>
      )}
    </section>
  );
}
