"use client";

// Client boundary: the workspace holds the notes, the folders and the
// selection, and every action updates them in place before the server answers.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Category } from "@cyberlearn/db";
import { extractWikiLinks } from "@cyberlearn/lib/notes/rich-markdown";
import { folderDescendants, parentMap } from "@cyberlearn/lib/notes/workspace";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useSlashFocus } from "@/hooks/use-slash-focus";
import { buildNotesZip, downloadBytes, noteFileContent, safeFileName } from "@/lib/notes/archive";
import {
  attachNoteAction,
  createNoteAction,
  detachNoteAction,
  emptyTrashAction,
  moveNotesAction,
  pinNoteAction,
  purgeNotesAction,
  renameNoteAction,
  restoreNotesAction,
  trashNotesAction,
} from "../_actions/note-actions";
import {
  createFolderAction,
  deleteFolderAction,
  moveFolderAction,
  recolorFolderAction,
  reiconFolderAction,
  renameFolderAction,
} from "../_actions/folder-actions";
import { noteCardCountsAction } from "../_actions/card-actions";
import { ContextMenu, useContextMenu } from "@/components/context-menu/context-menu";
import { EMPTY_FOLDER_DRAFT, type FolderDraft, type LessonChoice } from "./dialogs";
import { FolderTree, type WorkspaceView } from "./folder-tree";
import {
  FOLDER_DEFAULT_ICON,
  type SerializedFolder,
  type SerializedIncomingNote,
  type SerializedNote,
} from "./notes-shared";
import {
  WIDE_KEY,
  buildFolderMenuEntries,
  buildNoteMenuEntries,
  downloadPdf,
  fold,
  getViewTitle,
  readExpanded,
  saveExpanded,
  toArchive,
  today,
  type ConfirmState,
  type FolderDialogState,
  type Kind,
  type MergeAskState,
  type MovePickerState,
  type ReviewState,
  type Sort,
} from "./workspace/notes-workspace-utils";
import { NotesWorkspaceHeader } from "./workspace/notes-workspace-header";
import { NotesListColumn } from "./workspace/notes-list-column";
import { NotesPaneColumn } from "./workspace/notes-pane-column";
import { NotesDialogsHost } from "./workspace/notes-dialogs-host";
import "@/components/notes/rich-note.css";
import "./workspace.css";

interface Props {
  notes: SerializedNote[];
  folders: SerializedFolder[];
  incoming: SerializedIncomingNote[];
  openNoteId: string | null;
  cardCounts: { due: number; total: number };
}

export function NotesWorkspace({
  notes: initialNotes,
  folders: initialFolders,
  incoming: initialIncoming,
  openNoteId,
  cardCounts: initialCounts,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [notes, setNotes] = useState(initialNotes);
  const [folders, setFolders] = useState(initialFolders);
  const [incoming, setIncoming] = useState(initialIncoming);
  const [cardCounts, setCardCounts] = useState(initialCounts);
  // A fresh payload from the server (an import, a navigation) replaces the local copy.
  useEffect(() => {
    setNotes(initialNotes);
  }, [initialNotes]);
  useEffect(() => {
    setFolders(initialFolders);
  }, [initialFolders]);
  useEffect(() => {
    setIncoming(initialIncoming);
  }, [initialIncoming]);

  const [view, setView] = useState<WorkspaceView>({ kind: "all" });
  const [selectedId, setSelectedId] = useState<string | null>(openNoteId);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const lastChecked = useRef<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"ALL" | Category>("ALL");
  const [kind, setKind] = useState<Kind>("any");
  const [sort, setSort] = useState<Sort>("updated");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [renamingFolder, setRenamingFolder] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [treeOpen, setTreeOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  useSlashFocus(searchRef);
  const narrow = useMediaQuery("(max-width: 1099px)");
  const gridRef = useRef<HTMLDivElement>(null);
  // "Mode large": the tree and the list fold away, the note takes the width.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    try {
      setWide(window.localStorage.getItem(WIDE_KEY) === "1");
    } catch {
      // Storage blocked: the mode is only kept for the visit.
    }
  }, []);
  /**
   * Bring the workspace up under the navbar: the open note gets the whole
   * screen. After the address is updated (selectedId's effect), which would
   * otherwise put the page back where it was.
   */
  const focusGrid = useCallback(() => {
    window.setTimeout(() => {
      const grid = gridRef.current;
      if (grid && grid.getBoundingClientRect().top > 80) {
        grid.scrollIntoView({ block: "start", behavior: "smooth" });
      }
    }, 120);
  }, []);
  const toggleWide = useCallback(
    (next: boolean) => {
      setWide(next);
      if (next) focusGrid();
      try {
        window.localStorage.setItem(WIDE_KEY, next ? "1" : "0");
      } catch {
        // Storage blocked: the mode is only kept for the visit.
      }
    },
    [focusGrid],
  );
  useEffect(() => {
    if (!wide) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // Escape in the editor or a field is theirs (closing a completion…).
      if (e.target instanceof Element && e.target.closest(".cm-editor, input, textarea, select"))
        return;
      if (!document.querySelector('[role="dialog"]')) toggleWide(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [wide, toggleWide]);

  // Dialogs.
  const [folderDialog, setFolderDialog] = useState<FolderDialogState>(null);
  const [movePicker, setMovePicker] = useState<MovePickerState>(null);
  const [lessonPicker, setLessonPicker] = useState<SerializedNote | null>(null);
  const [mergeAsk, setMergeAsk] = useState<MergeAskState | null>(null);
  const [folderDelete, setFolderDelete] = useState<SerializedFolder | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [review, setReview] = useState<ReviewState | null>(null);
  const [sharing, setSharing] = useState<SerializedNote | null>(null);
  const [reading, setReading] = useState<SerializedIncomingNote | null>(null);
  const [exportMenu, setExportMenu] = useState(false);
  const { menu, open: openMenu, close: closeMenu } = useContextMenu();

  useEffect(() => {
    setNow(Date.now());
    setExpanded(readExpanded());
    const t = window.setInterval(() => {
      setNow(Date.now());
    }, 60_000);
    return () => {
      window.clearInterval(t);
    };
  }, []);

  useEffect(() => {
    if (openNoteId) setSelectedId(openNoteId);
  }, [openNoteId]);

  // The open note is in the address, so a reload or a shared link lands on it.
  useEffect(() => {
    const url = selectedId ? `/notes?note=${encodeURIComponent(selectedId)}` : "/notes";
    if (window.location.pathname + window.location.search !== url) {
      window.history.replaceState(window.history.state, "", url);
    }
  }, [selectedId]);

  const live = useMemo(() => notes.filter((n) => n.deletedAt === null), [notes]);
  const trash = useMemo(
    () =>
      notes
        .filter((n) => n.deletedAt !== null)
        .sort((a, b) => (b.deletedAt ?? "").localeCompare(a.deletedAt ?? "")),
    [notes],
  );
  const parents = useMemo(() => parentMap(folders), [folders]);

  const byTitle = useMemo(() => {
    const map = new Map<string, SerializedNote>();
    for (const n of [...live].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
      const key = fold(n.title);
      if (!map.has(key)) map.set(key, n);
    }
    return map;
  }, [live]);
  const linksOf = useMemo(
    () => new Map(live.map((n) => [n.id, extractWikiLinks(n.content)])),
    [live],
  );
  const linkTargets = useMemo(() => [...new Set(live.map((n) => n.title))], [live]);

  const selected = notes.find((n) => n.id === selectedId) ?? null;
  const backlinks = useMemo(() => {
    if (!selected) return [];
    const key = fold(selected.title);
    return live.filter((n) => n.id !== selected.id && (linksOf.get(n.id) ?? []).includes(key));
  }, [selected, live, linksOf]);

  const visible = useMemo(() => {
    let list: SerializedNote[];
    switch (view.kind) {
      case "trash":
        list = trash;
        break;
      case "received":
        list = [];
        break;
      case "pinned":
        list = live.filter((n) => n.pinned);
        break;
      case "free":
        list = live.filter((n) => n.lessonId === null);
        break;
      case "unfiled":
        list = live.filter((n) => n.folderId === null);
        break;
      case "folder": {
        const scope = new Set([view.id, ...folderDescendants(parents, view.id)]);
        list = live.filter((n) => n.folderId !== null && scope.has(n.folderId));
        break;
      }
      case "all":
        list = live;
    }
    const q = fold(query);
    if (q) {
      list = list.filter((n) => fold(`${n.title} ${n.lessonTitle ?? ""} ${n.content}`).includes(q));
    }
    if (category !== "ALL") list = list.filter((n) => n.lessonCategory === category);
    if (kind === "lesson") list = list.filter((n) => n.lessonId !== null);
    if (kind === "free") list = list.filter((n) => n.lessonId === null);
    const sorted = [...list].sort((a, b) => {
      if (view.kind !== "trash" && a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sort === "title") return a.title.localeCompare(b.title, "fr");
      if (sort === "created") return b.createdAt.localeCompare(a.createdAt);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    return sorted;
  }, [view, live, trash, parents, query, category, kind, sort]);

  const currentFolder =
    view.kind === "folder" ? (folders.find((f) => f.id === view.id) ?? null) : null;

  const patchNote = useCallback((id: string, patch: Partial<SerializedNote>) => {
    setNotes((list) => list.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  }, []);
  const refreshCards = useCallback(() => {
    void noteCardCountsAction().then(setCardCounts);
  }, []);

  const openNote = useCallback(
    (id: string) => {
      const target = notes.find((n) => n.id === id);
      if (target?.deletedAt && view.kind !== "trash") setView({ kind: "trash" });
      setSelectedId(id);
      setTreeOpen(false);
      focusGrid();
    },
    [notes, view.kind, focusGrid],
  );

  const createNote = async (title = "Nouvelle note", folderId?: string | null): Promise<void> => {
    const target = folderId !== undefined ? folderId : currentFolder ? currentFolder.id : null;
    const res = await createNoteAction({ title, folderId: target });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setNotes((list) => [res.note, ...list]);
    if (view.kind === "trash" || view.kind === "received") setView({ kind: "all" });
    setSelectedId(res.note.id);
    focusGrid();
    window.setTimeout(() => {
      const input = document.querySelector<HTMLInputElement>(".nw-pane__title");
      input?.focus();
      input?.select();
    }, 50);
  };

  const moveNotes = async (ids: string[], folderId: string | null): Promise<void> => {
    const before = new Map(notes.filter((n) => ids.includes(n.id)).map((n) => [n.id, n.folderId]));
    setNotes((list) => list.map((n) => (ids.includes(n.id) ? { ...n, folderId } : n)));
    const res = await moveNotesAction({ noteIds: ids, folderId });
    if (!res.ok) {
      setNotes((list) =>
        list.map((n) => (before.has(n.id) ? { ...n, folderId: before.get(n.id) ?? null } : n)),
      );
      toast.error("Déplacement impossible.");
      return;
    }
    const where = folderId
      ? (folders.find((f) => f.id === folderId)?.name ?? "le dossier")
      : "la racine";
    toast.success(
      `${String(res.moved)} note${res.moved > 1 ? "s" : ""} déplacée${res.moved > 1 ? "s" : ""} vers ${where}.`,
    );
  };

  const trashNotes = async (ids: string[]): Promise<void> => {
    const stamp = new Date().toISOString();
    const before = notes.filter((n) => ids.includes(n.id));
    setNotes((list) =>
      list.map((n) =>
        ids.includes(n.id)
          ? { ...n, deletedAt: stamp, pinned: false, lessonId: null, lessonSlug: null }
          : n,
      ),
    );
    if (selectedId && ids.includes(selectedId)) setSelectedId(null);
    setChecked(new Set());
    const res = await trashNotesAction({ noteIds: ids });
    if (!res.ok) {
      setNotes((list) => list.map((n) => before.find((b) => b.id === n.id) ?? n));
      toast.error("Impossible de mettre à la corbeille.");
      return;
    }
    refreshCards();
    toast(`${String(res.count)} note${res.count > 1 ? "s" : ""} dans la corbeille.`, {
      action: {
        label: "Annuler",
        onClick: () => {
          void restoreNotes(ids);
        },
      },
    });
  };

  const restoreNotes = async (ids: string[]): Promise<void> => {
    const res = await restoreNotesAction({ noteIds: ids });
    if (!res.ok) {
      toast.error("Restauration impossible.");
      return;
    }
    const back = new Map(res.notes.map((n) => [n.id, n]));
    setNotes((list) => list.map((n) => back.get(n.id) ?? n));
    setChecked(new Set());
    refreshCards();
    toast.success(
      res.freed.length > 0
        ? `Restaurée${res.notes.length > 1 ? "s" : ""}. ${String(res.freed.length)} note${res.freed.length > 1 ? "s reviennent" : " revient"} sans sa leçon (déjà prise ou retirée).`
        : `${String(res.notes.length)} note${res.notes.length > 1 ? "s" : ""} restaurée${res.notes.length > 1 ? "s" : ""}.`,
    );
  };

  const purgeNotes = (ids: string[]): void => {
    setConfirm({
      title: "Supprimer définitivement ?",
      body: (
        <p>
          {ids.length > 1 ? `Ces ${String(ids.length)} notes` : "Cette note"} et leurs cartes de
          révision seront effacées pour de bon. Impossible de revenir en arrière.
        </p>
      ),
      label: "Supprimer définitivement",
      run: () => {
        void purgeNotesAction({ noteIds: ids }).then((res) => {
          if (!res.ok) {
            toast.error("Suppression impossible.");
            return;
          }
          setNotes((list) => list.filter((n) => !ids.includes(n.id)));
          if (selectedId && ids.includes(selectedId)) setSelectedId(null);
          setChecked(new Set());
          toast.success("Supprimé définitivement.");
        });
      },
    });
  };

  const emptyTrash = (): void => {
    setConfirm({
      title: "Vider la corbeille ?",
      body: (
        <p>
          Les {trash.length} notes de la corbeille et leurs cartes seront effacées pour de bon.
          Impossible de revenir en arrière.
        </p>
      ),
      label: "Vider la corbeille",
      run: () => {
        void emptyTrashAction().then((res) => {
          if (!res.ok) return;
          setNotes((list) => list.filter((n) => n.deletedAt === null));
          if (selected?.deletedAt) setSelectedId(null);
          toast.success("Corbeille vidée.");
        });
      },
    });
  };

  const renameNote = async (id: string, title: string): Promise<boolean> => {
    const res = await renameNoteAction({ noteId: id, title });
    if (res.ok && res.title) patchNote(id, { title: res.title });
    return res.ok;
  };

  const togglePin = (note: SerializedNote): void => {
    patchNote(note.id, { pinned: !note.pinned });
    void pinNoteAction({ noteId: note.id, pinned: !note.pinned }).then((res) => {
      if (!res.ok) {
        patchNote(note.id, { pinned: note.pinned });
        toast.error("Impossible d'épingler.");
      }
    });
  };

  const attach = async (
    note: SerializedNote,
    lesson: LessonChoice,
    mode: "attach" | "merge",
  ): Promise<void> => {
    const res = await attachNoteAction({ noteId: note.id, lessonId: lesson.id, mode });
    if (!res.ok) {
      if (res.status === "conflict") {
        setMergeAsk({ note, lesson });
        return;
      }
      toast.error(res.error);
      return;
    }
    if (res.status === "merged") {
      const stamp = new Date().toISOString();
      setNotes((list) => {
        const rest = list
          .filter((n) => n.id !== res.note.id)
          .map((n) => (n.id === note.id ? { ...n, deletedAt: stamp, lessonId: null } : n));
        return [res.note, ...rest];
      });
      setSelectedId(res.note.id);
      toast.success(
        `Fusionnée dans ta note sur « ${lesson.title} ». L'ancienne est dans la corbeille.`,
      );
    } else {
      setNotes((list) => list.map((n) => (n.id === note.id ? res.note : n)));
      toast.success(`Rattachée à « ${lesson.title} ».`);
    }
  };

  const detach = (note: SerializedNote): void => {
    const before = { ...note };
    patchNote(note.id, {
      lessonId: null,
      lessonSlug: null,
      lessonTitle: null,
      lessonCategory: null,
      pathTitle: null,
      pathSlug: null,
    });
    void detachNoteAction({ noteId: note.id }).then((res) => {
      if (!res.ok) {
        patchNote(note.id, before);
        toast.error("Impossible de détacher la note.");
      } else {
        toast.success("Note détachée : elle devient une note libre.");
      }
    });
  };

  const exportNote = (note: SerializedNote, format: "md" | "pdf"): void => {
    if (format === "pdf") {
      void downloadPdf(`note=${encodeURIComponent(note.id)}`, note.title);
      return;
    }
    const content = noteFileContent(toArchive(note), window.location.origin);
    downloadBytes(
      new Blob([content], { type: "text/markdown;charset=utf-8" }),
      `${safeFileName(note.title)}.md`,
      "text/markdown",
    );
  };

  const exportZip = (
    rootFolderId: string | null,
    list: readonly SerializedNote[],
    name: string,
  ): void => {
    if (list.length === 0 && rootFolderId === null) {
      toast.error("Aucune note à exporter.");
      return;
    }
    const bytes = buildNotesZip({
      notes: list.map(toArchive),
      folders,
      rootFolderId,
      rootName: name,
      siteUrl: window.location.origin,
    });
    downloadBytes(bytes, `${safeFileName(name, "notes")} - ${today()}.zip`, "application/zip");
    toast.success(
      `${String(list.length)} note${list.length > 1 ? "s" : ""} exportée${list.length > 1 ? "s" : ""} en .zip.`,
    );
  };

  const submitFolder = (draft: FolderDraft): void => {
    if (!folderDialog) return;
    if (folderDialog.mode === "create") {
      void createFolderAction({
        name: draft.name,
        color: draft.color,
        icon: draft.icon,
        parentId: draft.parentId,
      }).then((res) => {
        if (!res.ok || !res.folder) {
          toast.error(res.error ?? "Création impossible.");
          return;
        }
        const folder = res.folder;
        setFolders((list) => [...list, folder]);
        if (draft.parentId) {
          setExpanded((set) => {
            const next = new Set(set).add(draft.parentId ?? "");
            saveExpanded(next);
            return next;
          });
        }
        setView({ kind: "folder", id: folder.id });
      });
      return;
    }
    const id = folderDialog.folderId;
    const old = folders.find((f) => f.id === id);
    if (!old) return;
    setFolders((list) =>
      list.map((f) =>
        f.id === id ? { ...f, name: draft.name, color: draft.color, icon: draft.icon } : f,
      ),
    );
    void Promise.all([
      draft.name !== old.name
        ? renameFolderAction({ folderId: id, name: draft.name })
        : Promise.resolve({ ok: true }),
      draft.color !== old.color
        ? recolorFolderAction({ folderId: id, color: draft.color })
        : Promise.resolve({ ok: true }),
      draft.icon !== (old.icon ?? FOLDER_DEFAULT_ICON)
        ? reiconFolderAction({ folderId: id, icon: draft.icon })
        : Promise.resolve({ ok: true }),
    ]).then((results) => {
      if (results.some((r) => !r.ok)) {
        setFolders((list) => list.map((f) => (f.id === id ? old : f)));
        toast.error("Modification impossible.");
      }
    });
  };

  const renameFolderInline = (id: string, name: string | null): void => {
    setRenamingFolder(null);
    const old = folders.find((f) => f.id === id);
    const next = name?.trim();
    if (!old || !next || next === old.name) return;
    setFolders((list) => list.map((f) => (f.id === id ? { ...f, name: next } : f)));
    void renameFolderAction({ folderId: id, name: next }).then((res) => {
      if (!res.ok) {
        setFolders((list) => list.map((f) => (f.id === id ? old : f)));
        toast.error("Renommage impossible.");
      }
    });
  };

  const moveFolder = (id: string, parentId: string | null): void => {
    const old = folders.find((f) => f.id === id);
    if (!old || old.parentId === parentId) return;
    setFolders((list) => list.map((f) => (f.id === id ? { ...f, parentId } : f)));
    void moveFolderAction({ folderId: id, parentId }).then((res) => {
      if (!res.ok) {
        setFolders((list) => list.map((f) => (f.id === id ? old : f)));
        toast.error(res.error);
        return;
      }
      if (parentId) {
        setExpanded((set) => {
          const next = new Set(set).add(parentId);
          saveExpanded(next);
          return next;
        });
      }
    });
  };

  const deleteFolder = (folder: SerializedFolder, mode: "lift" | "trash"): void => {
    setFolderDelete(null);
    void deleteFolderAction({ folderId: folder.id, mode }).then((res) => {
      if (!res.ok) {
        toast.error("Suppression impossible.");
        return;
      }
      const subtree = new Set([folder.id, ...folderDescendants(parents, folder.id)]);
      const parentId = parents.get(folder.id) ?? null;
      if (mode === "lift") {
        setFolders((list) =>
          list
            .filter((f) => f.id !== folder.id)
            .map((f) => (f.parentId === folder.id ? { ...f, parentId } : f)),
        );
        setNotes((list) =>
          list.map((n) => (n.folderId === folder.id ? { ...n, folderId: parentId } : n)),
        );
      } else {
        const stamp = new Date().toISOString();
        setFolders((list) => list.filter((f) => !subtree.has(f.id)));
        setNotes((list) =>
          list.map((n) =>
            n.folderId !== null && subtree.has(n.folderId)
              ? { ...n, folderId: null, deletedAt: n.deletedAt ?? stamp, lessonId: null }
              : n,
          ),
        );
        refreshCards();
      }
      if (view.kind === "folder" && subtree.has(view.id)) setView({ kind: "all" });
      toast.success(
        mode === "trash" && res.trashed > 0
          ? `Dossier supprimé, ${String(res.trashed)} note${res.trashed > 1 ? "s" : ""} dans la corbeille.`
          : "Dossier supprimé.",
      );
    });
  };

  const toggleFolder = (id: string): void => {
    setExpanded((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveExpanded(next);
      return next;
    });
  };

  const check = (id: string, mode: "toggle" | "range"): void => {
    setChecked((set) => {
      const next = new Set(set);
      if (mode === "range" && lastChecked.current) {
        const ids = visible.map((n) => n.id);
        const a = ids.indexOf(lastChecked.current);
        const b = ids.indexOf(id);
        if (a >= 0 && b >= 0) {
          for (const x of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) next.add(x);
          return next;
        }
      }
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    lastChecked.current = id;
  };
  useEffect(() => {
    setChecked(new Set());
  }, [view]);

  const noteMenu = (
    point: { x: number; y: number },
    anchor: HTMLElement,
    note: SerializedNote,
  ): void => {
    const entries = buildNoteMenuEntries(note, {
      restoreNotes,
      purgeNotes,
      openNote,
      togglePin,
      onMove: (n) => {
        setMovePicker({ kind: "notes", ids: [n.id], current: n.folderId });
      },
      detach,
      onAttach: setLessonPicker,
      exportNote,
      onShare: setSharing,
      trashNotes,
    });
    openMenu({ x: point.x, y: point.y, label: note.title, entries, returnFocus: anchor });
  };

  const folderMenu = (
    point: { x: number; y: number },
    anchor: HTMLElement,
    folder: SerializedFolder,
  ): void => {
    const scope = new Set([folder.id, ...folderDescendants(parents, folder.id)]);
    const inside = live.filter((n) => n.folderId !== null && scope.has(n.folderId));
    const entries = buildFolderMenuEntries(folder, inside, parents.get(folder.id) ?? null, {
      createNote,
      setFolderDialog,
      setRenamingFolder,
      setMovePicker,
      setReview,
      exportZip,
      live,
      setFolderDelete,
    });
    openMenu({ x: point.x, y: point.y, label: folder.name, entries, returnFocus: anchor });
  };

  const resolveLink = useCallback(
    (target: string): string | null => {
      const n = byTitle.get(fold(target));
      return n ? `/notes?note=${encodeURIComponent(n.id)}` : null;
    },
    [byTitle],
  );
  const openLink = useCallback(
    (target: string): void => {
      const n = byTitle.get(fold(target));
      if (n) openNote(n.id);
    },
    [byTitle, openNote],
  );
  const createLinked = useCallback(
    (target: string): void => {
      void createNote(target, selected?.folderId ?? null);
    },
    // createNote reads the latest state on each call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected?.folderId],
  );

  const viewTitle = getViewTitle(view, currentFolder);
  const showPane = !narrow || selected !== null;
  const showList = !narrow || selected === null;

  return (
    <div
      className="page-container learning-catalogue learning-workspace notes-workspace nw"
      data-wide={wide && selected?.deletedAt === null ? "true" : undefined}
    >
      <NotesWorkspaceHeader
        liveCount={live.length}
        folderCount={folders.length}
        cardCounts={cardCounts}
        currentFolder={currentFolder}
        live={live}
        exportMenu={exportMenu}
        setExportMenu={setExportMenu}
        onCreateNote={() => void createNote()}
        onOpenFolderDialog={setFolderDialog}
        onOpenImport={() => {
          setImportOpen(true);
        }}
        onExportZip={exportZip}
        onStartReview={setReview}
      />

      <div className="nw-grid" ref={gridRef} data-narrow={narrow ? "true" : undefined}>
        {narrow ? (
          <button
            type="button"
            className="nw-tree-toggle"
            aria-expanded={treeOpen}
            onClick={() => {
              setTreeOpen((o) => !o);
            }}
          >
            ☰ {viewTitle}
          </button>
        ) : null}
        <aside className="nw-col nw-col--tree" hidden={narrow && !treeOpen}>
          <FolderTree
            folders={folders}
            notes={live}
            incomingCount={incoming.length}
            trashCount={trash.length}
            view={view}
            onView={(v) => {
              setView(v);
              setTreeOpen(false);
              if (narrow) setSelectedId(null);
            }}
            expanded={expanded}
            onToggle={toggleFolder}
            onDropNotes={(ids, folderId) => void moveNotes(ids, folderId)}
            onDropFolder={moveFolder}
            onFolderMenu={folderMenu}
            onNewFolder={(parentId) => {
              setFolderDialog({ mode: "create", draft: { ...EMPTY_FOLDER_DRAFT, parentId } });
            }}
            renamingId={renamingFolder}
            onRename={renameFolderInline}
            onStartRename={setRenamingFolder}
          />
        </aside>

        {showList ? (
          <NotesListColumn
            view={view}
            viewTitle={viewTitle}
            trashCount={trash.length}
            searchRef={searchRef}
            query={query}
            setQuery={setQuery}
            category={category}
            setCategory={setCategory}
            kind={kind}
            setKind={setKind}
            sort={sort}
            setSort={setSort}
            checked={checked}
            setChecked={setChecked}
            visible={visible}
            live={live}
            folders={folders}
            incoming={incoming}
            selectedId={selectedId}
            now={now}
            onEmptyTrash={emptyTrash}
            onRestoreNotes={restoreNotes}
            onPurgeNotes={purgeNotes}
            onMovePicker={setMovePicker}
            onExportZip={exportZip}
            onTrashNotes={trashNotes}
            onOpenNote={openNote}
            onCheck={check}
            onNoteMenu={noteMenu}
            onCreateNote={() => void createNote()}
            onReadIncoming={setReading}
          />
        ) : null}

        {showPane ? (
          <NotesPaneColumn
            selected={selected}
            folders={folders}
            linkTargets={linkTargets}
            backlinks={backlinks}
            narrow={narrow}
            wide={wide}
            resolveLink={resolveLink}
            onOpenLink={openLink}
            onCreateLink={createLinked}
            onOpenNote={openNote}
            onSaved={(id, patch) => {
              patchNote(id, patch);
            }}
            onRename={renameNote}
            onPin={togglePin}
            onMove={(note) => {
              setMovePicker({ kind: "notes", ids: [note.id], current: note.folderId });
            }}
            onAttach={setLessonPicker}
            onDetach={detach}
            onTrash={(note) => void trashNotes([note.id])}
            onShare={setSharing}
            onExport={exportNote}
            onCardsChanged={refreshCards}
            onCloseSelected={() => {
              setSelectedId(null);
            }}
            onToggleWide={() => {
              toggleWide(!wide);
            }}
            onRestoreSelected={(id) => void restoreNotes([id])}
            onPurgeSelected={(id) => {
              purgeNotes([id]);
            }}
            onCreateNote={() => void createNote()}
          />
        ) : null}
      </div>

      {menu ? <ContextMenu menu={menu} onClose={closeMenu} /> : null}

      <NotesDialogsHost
        folders={folders}
        currentFolderId={currentFolder?.id ?? null}
        folderDialog={folderDialog}
        setFolderDialog={setFolderDialog}
        onSubmitFolder={submitFolder}
        movePicker={movePicker}
        setMovePicker={setMovePicker}
        onMoveFolder={moveFolder}
        onMoveNotes={moveNotes}
        onClearChecked={() => {
          setChecked(new Set());
        }}
        lessonPicker={lessonPicker}
        setLessonPicker={setLessonPicker}
        onAttach={attach}
        mergeAsk={mergeAsk}
        setMergeAsk={setMergeAsk}
        confirm={confirm}
        setConfirm={setConfirm}
        folderDelete={folderDelete}
        setFolderDelete={setFolderDelete}
        onDeleteFolder={deleteFolder}
        importOpen={importOpen}
        setImportOpen={setImportOpen}
        onImportDone={() => {
          router.refresh();
        }}
        review={review}
        setReview={setReview}
        onRefreshCards={refreshCards}
        sharing={sharing}
        setSharing={setSharing}
        reading={reading}
        setReading={setReading}
        onRemoveIncoming={(id) => {
          setIncoming((list) => list.filter((n) => n.id !== id));
        }}
      />
    </div>
  );
}
