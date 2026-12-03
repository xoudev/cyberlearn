"use client";

import React from "react";
import { ALL_NOTES_ROOT } from "@/lib/notes/archive";
import { Btn, EMPTY_FOLDER_DRAFT } from "../dialogs";
import type { SerializedFolder, SerializedNote } from "../notes-shared";
import { downloadPdf, type FolderDialogState, type ReviewState } from "./notes-workspace-utils";

interface NotesWorkspaceHeaderProps {
  liveCount: number;
  folderCount: number;
  cardCounts: { due: number; total: number };
  currentFolder: SerializedFolder | null;
  live: readonly SerializedNote[];
  exportMenu: boolean;
  setExportMenu: React.Dispatch<React.SetStateAction<boolean>>;
  onCreateNote: () => void;
  onOpenFolderDialog: (state: FolderDialogState) => void;
  onOpenImport: () => void;
  onExportZip: (folderId: string | null, subset: readonly SerializedNote[], label: string) => void;
  onStartReview: (state: ReviewState) => void;
}

export function NotesWorkspaceHeader({
  liveCount,
  folderCount,
  cardCounts,
  currentFolder,
  live,
  exportMenu,
  setExportMenu,
  onCreateNote,
  onOpenFolderDialog,
  onOpenImport,
  onExportZip,
  onStartReview,
}: NotesWorkspaceHeaderProps): React.JSX.Element {
  return (
    <>
      <header className="catalogue-masthead">
        <div className="catalogue-masthead__title">
          <p className="catalogue-masthead__eyebrow">Conserver / Ton savoir, avec tes mots</p>
          <h1>
            Bloc-notes<span>.</span>
          </h1>
          <p>Tes notes, libres ou liées aux leçons, rangées à ta façon.</p>
        </div>
        <div className="nw-head__actions">
          <Btn variant="primary" onClick={onCreateNote}>
            + Nouvelle note
          </Btn>
          <Btn
            onClick={() => {
              onOpenFolderDialog({
                mode: "create",
                draft: { ...EMPTY_FOLDER_DRAFT, parentId: currentFolder?.id ?? null },
              });
            }}
          >
            Nouveau dossier
          </Btn>
          <Btn onClick={onOpenImport}>Importer</Btn>
          <div className="nw-menu">
            <Btn
              aria-haspopup="menu"
              aria-expanded={exportMenu}
              onClick={() => {
                setExportMenu((o) => !o);
              }}
            >
              Exporter ▾
            </Btn>
            {exportMenu ? (
              <div
                className="nw-menu__pop"
                role="menu"
                onMouseLeave={() => {
                  setExportMenu(false);
                }}
              >
                {currentFolder ? (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setExportMenu(false);
                        onExportZip(currentFolder.id, live, currentFolder.name);
                      }}
                    >
                      « {currentFolder.name} » en .zip
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setExportMenu(false);
                        void downloadPdf(
                          `folder=${encodeURIComponent(currentFolder.id)}`,
                          currentFolder.name,
                        );
                      }}
                    >
                      « {currentFolder.name} » en PDF
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenu(false);
                    onExportZip(null, live, ALL_NOTES_ROOT);
                  }}
                >
                  Toutes les notes en .zip
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenu(false);
                    void downloadPdf("scope=all", "Toutes mes notes");
                  }}
                >
                  Toutes les notes en PDF
                </button>
              </div>
            ) : null}
          </div>
          <Btn
            variant={cardCounts.due > 0 ? "primary" : "ghost"}
            className={`nw-btn nw-btn--${cardCounts.due > 0 ? "primary" : "ghost"} nw-review-btn`}
            onClick={() => {
              onStartReview({ label: "toutes tes notes" });
            }}
          >
            Réviser mes cartes{cardCounts.due > 0 ? ` (${String(cardCounts.due)})` : ""}
          </Btn>
        </div>
      </header>
      <div className="catalogue-ledger">
        <span>
          <b>{liveCount}</b> note{liveCount > 1 ? "s" : ""}
        </span>
        <span>
          <b>{folderCount}</b> dossier{folderCount > 1 ? "s" : ""}
        </span>
        <span>
          <b>{cardCounts.total}</b> carte{cardCounts.total > 1 ? "s" : ""}
        </span>
        <span className="catalogue-ledger__total">Ton carnet personnel</span>
      </div>
    </>
  );
}
