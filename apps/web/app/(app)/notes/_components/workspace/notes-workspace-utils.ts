"use client";

import { toast } from "sonner";
import type { Category } from "@cyberlearn/db";
import { normalizeNoteTitle } from "@cyberlearn/lib/notes/rich-markdown";
import { CATEGORY_META } from "@cyberlearn/lib/content/vocabulary";
import { downloadBytes, safeFileName, type ArchiveNote } from "@/lib/notes/archive";
import type { MenuEntry } from "@/components/context-menu/context-menu";
import { EMPTY_FOLDER_DRAFT, type FolderDraft, type LessonChoice } from "../dialogs";
import type { WorkspaceView } from "../folder-tree";
import {
  FOLDER_DEFAULT_ICON,
  FOLDER_ICON_NAMES,
  type FolderIconName,
  type SerializedFolder,
  type SerializedNote,
} from "../notes-shared";

export type Sort = "updated" | "created" | "title";
export type Kind = "any" | "lesson" | "free";

export const SORTS: readonly Sort[] = ["updated", "created", "title"];
export const KINDS: readonly Kind[] = ["any", "lesson", "free"];
export const CATEGORIES: readonly ("ALL" | Category)[] = ["ALL", "CYBERSEC", "DEV", "NETWORK"];

export const EXPANDED_KEY = "notes.expanded-folders";
export const WIDE_KEY = "notes.wide";

export type FolderDialogState =
  | { mode: "create"; draft: FolderDraft }
  | { mode: "edit"; folderId: string; draft: FolderDraft }
  | null;

export type MovePickerState =
  | { kind: "notes"; ids: string[]; current: string | null }
  | { kind: "folder"; id: string; current: string | null }
  | null;

export interface MergeAskState {
  note: SerializedNote;
  lesson: LessonChoice;
}

export interface ConfirmState {
  title: string;
  body: React.ReactNode;
  label: string;
  run: () => void;
}

export interface ReviewState {
  label: string;
  noteIds?: string[];
}

/** The member of `options` equal to `value`, or `fallback`. */
export function pick<T extends string>(options: readonly T[], value: string, fallback: T): T {
  return options.find((o) => o === value) ?? fallback;
}

export function readExpanded(): Set<string> {
  try {
    const raw = window.localStorage.getItem(EXPANDED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(
      Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [],
    );
  } catch {
    return new Set();
  }
}

export function saveExpanded(set: ReadonlySet<string>): void {
  try {
    window.localStorage.setItem(EXPANDED_KEY, JSON.stringify([...set]));
  } catch {
    // Storage blocked: folding is only remembered for the visit.
  }
}

export const fold = (s: string): string => normalizeNoteTitle(s);

export function toArchive(n: SerializedNote): ArchiveNote {
  return {
    id: n.id,
    title: n.title,
    content: n.content,
    folderId: n.folderId,
    lessonTitle: n.lessonTitle,
    lessonSlug: n.lessonSlug,
    pathTitle: n.pathTitle,
    categoryLabel: n.lessonCategory ? CATEGORY_META[n.lessonCategory].short : null,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
  };
}

export const today = (): string => new Date().toISOString().slice(0, 10);

/** Fetch a PDF from the export route and save it, with a toast while it renders. */
export async function downloadPdf(query: string, name: string): Promise<void> {
  const id = toast.loading("Préparation du PDF…");
  try {
    const res = await fetch(`/api/notes/pdf?${query}`, { credentials: "same-origin" });
    if (!res.ok) {
      let message = "Export PDF impossible.";
      try {
        const body: unknown = await res.json();
        if (
          typeof body === "object" &&
          body !== null &&
          "error" in body &&
          typeof body.error === "string"
        ) {
          message = body.error;
        }
      } catch {
        // Not JSON: keep the generic message.
      }
      toast.error(message, { id });
      return;
    }
    downloadBytes(await res.blob(), `${safeFileName(name, "notes")}.pdf`, "application/pdf");
    toast.success("PDF prêt.", { id });
  } catch {
    toast.error("Export PDF impossible. Vérifie ta connexion.", { id });
  }
}

export function getViewTitle(view: WorkspaceView, currentFolder: SerializedFolder | null): string {
  if (view.kind === "folder") return currentFolder?.name ?? "Dossier";
  return {
    all: "Toutes les notes",
    pinned: "Épinglées",
    free: "Notes libres",
    unfiled: "Sans dossier",
    received: "Reçues",
    trash: "Corbeille",
  }[view.kind];
}

export function buildNoteMenuEntries(
  note: SerializedNote,
  handlers: {
    restoreNotes: (ids: string[]) => Promise<void>;
    purgeNotes: (ids: string[]) => void;
    openNote: (id: string) => void;
    togglePin: (note: SerializedNote) => void;
    onMove: (note: SerializedNote) => void;
    detach: (note: SerializedNote) => void;
    onAttach: (note: SerializedNote) => void;
    exportNote: (note: SerializedNote, format: "md" | "pdf") => void;
    onShare: (note: SerializedNote) => void;
    trashNotes: (ids: string[]) => Promise<void>;
  },
): MenuEntry[] {
  if (note.deletedAt) {
    return [
      {
        kind: "item",
        id: "restore",
        label: "Restaurer",
        onSelect: () => void handlers.restoreNotes([note.id]),
      },
      { kind: "separator", id: "s1" },
      {
        kind: "item",
        id: "purge",
        label: "Supprimer définitivement",
        danger: true,
        onSelect: () => {
          handlers.purgeNotes([note.id]);
        },
      },
    ];
  }

  return [
    {
      kind: "item",
      id: "open",
      label: "Ouvrir",
      onSelect: () => {
        handlers.openNote(note.id);
      },
    },
    {
      kind: "item",
      id: "pin",
      label: note.pinned ? "Désépingler" : "Épingler",
      onSelect: () => {
        handlers.togglePin(note);
      },
    },
    {
      kind: "item",
      id: "move",
      label: "Déplacer vers…",
      onSelect: () => {
        handlers.onMove(note);
      },
    },
    note.lessonId
      ? {
          kind: "item",
          id: "detach",
          label: "Détacher de la leçon",
          onSelect: () => {
            handlers.detach(note);
          },
        }
      : {
          kind: "item",
          id: "attach",
          label: "Rattacher à une leçon…",
          onSelect: () => {
            handlers.onAttach(note);
          },
        },
    { kind: "separator", id: "s1" },
    {
      kind: "item",
      id: "md",
      label: "Exporter en .md",
      onSelect: () => {
        handlers.exportNote(note, "md");
      },
    },
    {
      kind: "item",
      id: "pdf",
      label: "Exporter en PDF",
      onSelect: () => {
        handlers.exportNote(note, "pdf");
      },
    },
    {
      kind: "item",
      id: "share",
      label: "Partager…",
      onSelect: () => {
        handlers.onShare(note);
      },
    },
    { kind: "separator", id: "s2" },
    {
      kind: "item",
      id: "trash",
      label: "Mettre à la corbeille",
      danger: true,
      onSelect: () => void handlers.trashNotes([note.id]),
    },
  ];
}

export function buildFolderMenuEntries(
  folder: SerializedFolder,
  inside: readonly SerializedNote[],
  parentId: string | null,
  handlers: {
    createNote: (title?: string, folderId?: string | null) => Promise<void>;
    setFolderDialog: (state: FolderDialogState) => void;
    setRenamingFolder: (id: string | null) => void;
    setMovePicker: (state: MovePickerState) => void;
    setReview: (state: ReviewState | null) => void;
    exportZip: (folderId: string | null, subset: readonly SerializedNote[], label: string) => void;
    live: readonly SerializedNote[];
    setFolderDelete: (folder: SerializedFolder | null) => void;
  },
): MenuEntry[] {
  return [
    {
      kind: "item",
      id: "new-note",
      label: "Nouvelle note ici",
      onSelect: () => void handlers.createNote("Nouvelle note", folder.id),
    },
    {
      kind: "item",
      id: "new-sub",
      label: "Nouveau sous-dossier",
      onSelect: () => {
        handlers.setFolderDialog({
          mode: "create",
          draft: { ...EMPTY_FOLDER_DRAFT, parentId: folder.id },
        });
      },
    },
    { kind: "separator", id: "s1" },
    {
      kind: "item",
      id: "rename",
      label: "Renommer",
      onSelect: () => {
        handlers.setRenamingFolder(folder.id);
      },
    },
    {
      kind: "item",
      id: "edit",
      label: "Couleur et icône…",
      onSelect: () => {
        handlers.setFolderDialog({
          mode: "edit",
          folderId: folder.id,
          draft: {
            name: folder.name,
            color: folder.color,
            icon: (FOLDER_ICON_NAMES as readonly string[]).includes(folder.icon ?? "")
              ? // SAFETY: guarded by FOLDER_ICON_NAMES.includes check above.
                (folder.icon as FolderIconName)
              : FOLDER_DEFAULT_ICON,
            parentId: folder.parentId,
          },
        });
      },
    },
    {
      kind: "item",
      id: "move",
      label: "Déplacer vers…",
      onSelect: () => {
        handlers.setMovePicker({ kind: "folder", id: folder.id, current: parentId });
      },
    },
    { kind: "separator", id: "s2" },
    {
      kind: "item",
      id: "review",
      label: "Réviser les cartes du dossier",
      disabled: inside.length === 0,
      onSelect: () => {
        handlers.setReview({ label: folder.name, noteIds: inside.map((n) => n.id) });
      },
    },
    {
      kind: "item",
      id: "zip",
      label: "Exporter le dossier (.zip)",
      onSelect: () => {
        handlers.exportZip(folder.id, handlers.live, folder.name);
      },
    },
    {
      kind: "item",
      id: "pdf",
      label: "Exporter le dossier (PDF)",
      disabled: inside.length === 0,
      onSelect: () => void downloadPdf(`folder=${encodeURIComponent(folder.id)}`, folder.name),
    },
    { kind: "separator", id: "s3" },
    {
      kind: "item",
      id: "delete",
      label: "Supprimer le dossier…",
      danger: true,
      onSelect: () => {
        handlers.setFolderDelete(folder);
      },
    },
  ];
}
