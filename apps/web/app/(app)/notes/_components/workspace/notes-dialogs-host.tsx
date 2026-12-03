"use client";

import React from "react";
import { ModalShell } from "@cyberlearn/ui";
import { toast } from "sonner";
import { NOTE_TRASH_DAYS } from "@cyberlearn/lib/notes/workspace";
import { NOTE_REPORT_SENT } from "@cyberlearn/lib/notes/report-reasons";
import { dismissSharedNoteAction, reportSharedNoteAction } from "../../_actions/share-actions";
import {
  Btn,
  CardsReviewDialog,
  ConfirmDialog,
  EMPTY_FOLDER_DRAFT,
  FolderDialog,
  FolderPickerDialog,
  ImportDialog,
  LessonPickerDialog,
  ReceivedNoteDialog,
  type FolderDraft,
  type LessonChoice,
} from "../dialogs";
import { ShareDialog } from "../share-dialog";
import type { SerializedFolder, SerializedIncomingNote, SerializedNote } from "../notes-shared";
import type {
  ConfirmState,
  FolderDialogState,
  MergeAskState,
  MovePickerState,
  ReviewState,
} from "./notes-workspace-utils";

interface NotesDialogsHostProps {
  folders: readonly SerializedFolder[];
  currentFolderId: string | null;
  folderDialog: FolderDialogState;
  setFolderDialog: (state: FolderDialogState) => void;
  onSubmitFolder: (draft: FolderDraft) => void;
  movePicker: MovePickerState;
  setMovePicker: (state: MovePickerState) => void;
  onMoveFolder: (id: string, target: string | null) => void;
  onMoveNotes: (ids: string[], target: string | null) => Promise<void>;
  onClearChecked: () => void;
  lessonPicker: SerializedNote | null;
  setLessonPicker: (note: SerializedNote | null) => void;
  onAttach: (note: SerializedNote, lesson: LessonChoice, mode: "attach" | "merge") => Promise<void>;
  mergeAsk: MergeAskState | null;
  setMergeAsk: (state: MergeAskState | null) => void;
  confirm: ConfirmState | null;
  setConfirm: (state: ConfirmState | null) => void;
  folderDelete: SerializedFolder | null;
  setFolderDelete: (folder: SerializedFolder | null) => void;
  onDeleteFolder: (folder: SerializedFolder, mode: "lift" | "trash") => void;
  importOpen: boolean;
  setImportOpen: (open: boolean) => void;
  onImportDone: () => void;
  review: ReviewState | null;
  setReview: (state: ReviewState | null) => void;
  onRefreshCards: () => void;
  sharing: SerializedNote | null;
  setSharing: (note: SerializedNote | null) => void;
  reading: SerializedIncomingNote | null;
  setReading: (note: SerializedIncomingNote | null) => void;
  onRemoveIncoming: (id: string) => void;
}

export function NotesDialogsHost({
  folders,
  currentFolderId,
  folderDialog,
  setFolderDialog,
  onSubmitFolder,
  movePicker,
  setMovePicker,
  onMoveFolder,
  onMoveNotes,
  onClearChecked,
  lessonPicker,
  setLessonPicker,
  onAttach,
  mergeAsk,
  setMergeAsk,
  confirm,
  setConfirm,
  folderDelete,
  setFolderDelete,
  onDeleteFolder,
  importOpen,
  setImportOpen,
  onImportDone,
  review,
  setReview,
  onRefreshCards,
  sharing,
  setSharing,
  reading,
  setReading,
  onRemoveIncoming,
}: NotesDialogsHostProps): React.JSX.Element {
  return (
    <>
      <FolderDialog
        open={folderDialog !== null}
        mode={folderDialog?.mode ?? "create"}
        initial={folderDialog?.draft ?? EMPTY_FOLDER_DRAFT}
        folders={folders}
        onSubmit={onSubmitFolder}
        onClose={() => {
          setFolderDialog(null);
        }}
      />
      <FolderPickerDialog
        open={movePicker !== null}
        title={movePicker?.kind === "folder" ? "Déplacer le dossier vers…" : "Déplacer vers…"}
        folders={folders}
        movingFolderId={movePicker?.kind === "folder" ? movePicker.id : null}
        current={movePicker?.current ?? null}
        onPick={(target) => {
          if (!movePicker) return;
          if (movePicker.kind === "folder") onMoveFolder(movePicker.id, target);
          else void onMoveNotes(movePicker.ids, target);
          onClearChecked();
        }}
        onClose={() => {
          setMovePicker(null);
        }}
      />
      <LessonPickerDialog
        open={lessonPicker !== null}
        onPick={(lesson) => {
          const note = lessonPicker;
          setLessonPicker(null);
          if (note) void onAttach(note, lesson, "attach");
        }}
        onClose={() => {
          setLessonPicker(null);
        }}
      />
      <ConfirmDialog
        open={mergeAsk !== null}
        title="Fusionner les deux notes ?"
        confirmLabel="Fusionner"
        onConfirm={() => {
          if (mergeAsk) void onAttach(mergeAsk.note, mergeAsk.lesson, "merge");
        }}
        onClose={() => {
          setMergeAsk(null);
        }}
      >
        <p>
          Tu as déjà une note sur « {mergeAsk?.lesson.title} ». Une leçon n&apos;a qu&apos;une note
          : celle-ci sera ajoutée à la suite de l&apos;autre, puis placée dans la corbeille. Rien
          n&apos;est perdu.
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ""}
        confirmLabel={confirm?.label ?? "Confirmer"}
        danger
        onConfirm={() => confirm?.run()}
        onClose={() => {
          setConfirm(null);
        }}
      >
        {confirm?.body}
      </ConfirmDialog>
      <ModalShell
        open={folderDelete !== null}
        onClose={() => {
          setFolderDelete(null);
        }}
        title={`Supprimer « ${folderDelete?.name ?? ""} » ?`}
        maxWidth={560}
        className="notes-workspace nw-dialog"
        actions={
          folderDelete ? (
            <>
              <Btn
                onClick={() => {
                  setFolderDelete(null);
                }}
              >
                Annuler
              </Btn>
              <Btn
                variant="danger"
                onClick={() => {
                  onDeleteFolder(folderDelete, "trash");
                }}
              >
                Notes à la corbeille
              </Btn>
              <Btn
                variant="primary"
                onClick={() => {
                  onDeleteFolder(folderDelete, "lift");
                }}
              >
                Garder les notes
              </Btn>
            </>
          ) : undefined
        }
      >
        <div className="nw-dialog__body">
          <p>
            <strong>Garder les notes</strong> : ses notes et sous-dossiers remontent d&apos;un
            niveau.
          </p>
          <p>
            <strong>Notes à la corbeille</strong> : ses notes, sous-dossiers compris, partent dans
            la corbeille ({NOTE_TRASH_DAYS} jours pour les récupérer) et ses sous-dossiers sont
            supprimés.
          </p>
        </div>
      </ModalShell>
      <ImportDialog
        open={importOpen}
        folders={folders}
        defaultFolderId={currentFolderId}
        onDone={onImportDone}
        onClose={() => {
          setImportOpen(false);
        }}
      />
      <CardsReviewDialog
        open={review !== null}
        scopeLabel={review?.label ?? ""}
        noteIds={review?.noteIds}
        onClose={() => {
          setReview(null);
          onRefreshCards();
        }}
        onAnswered={() => undefined}
      />
      {sharing ? (
        <ModalShell
          open
          onClose={() => {
            setSharing(null);
          }}
          eyebrow="Partager"
          title={sharing.title}
          maxWidth={640}
          className="notes-workspace nw-dialog"
        >
          <div className="nw-dialog__body">
            <ShareDialog
              noteId={sharing.id}
              lessonTitle={sharing.title}
              onClose={() => {
                setSharing(null);
              }}
            />
          </div>
        </ModalShell>
      ) : null}
      {reading ? (
        <ReceivedNoteDialog
          note={reading}
          onClose={() => {
            setReading(null);
          }}
          onDismiss={async () => {
            const res = await dismissSharedNoteAction(reading.id);
            if (res.ok) onRemoveIncoming(reading.id);
            return res.ok;
          }}
          onReport={async (input) => {
            const res = await reportSharedNoteAction({ noteId: reading.id, ...input });
            if (res.ok) {
              onRemoveIncoming(reading.id);
              toast.success(NOTE_REPORT_SENT);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
        />
      ) : null}
    </>
  );
}
