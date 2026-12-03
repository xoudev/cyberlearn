"use client";

import React from "react";
import { ModalShell } from "@cyberlearn/ui";
import { folderAncestors, parentMap } from "@cyberlearn/lib/notes/workspace";
import type { SerializedFolder } from "../notes-shared";

/** Folders in tree order with their depth, for a picker. */
export function flattenFolders(
  folders: readonly SerializedFolder[],
): { folder: SerializedFolder; depth: number }[] {
  const parents = parentMap(folders);
  const childrenOf = new Map<string | null, SerializedFolder[]>();
  for (const f of folders) {
    const p = parents.get(f.id) ?? null;
    childrenOf.set(p, [...(childrenOf.get(p) ?? []), f]);
  }
  const out: { folder: SerializedFolder; depth: number }[] = [];
  const walk = (parent: string | null, depth: number): void => {
    const list = (childrenOf.get(parent) ?? []).sort((a, b) => a.position - b.position);
    for (const f of list) {
      out.push({ folder: f, depth });
      walk(f.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export function Btn({
  variant = "ghost",
  children,
  ...rest
}: React.ComponentProps<"button"> & {
  variant?: "primary" | "ghost" | "danger" | "quiet";
}): React.JSX.Element {
  return (
    <button type="button" className={`nw-btn nw-btn--${variant}`} {...rest}>
      {children}
    </button>
  );
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={title}
      maxWidth={520}
      className="notes-workspace nw-dialog"
      actions={
        <>
          <Btn onClick={onClose}>Annuler</Btn>
          <Btn
            variant={danger ? "danger" : "primary"}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Btn>
        </>
      }
    >
      <div className="nw-dialog__body">{children}</div>
    </ModalShell>
  );
}

/** The folder names above a folder, for a breadcrumb. */
export function breadcrumbOf(
  folders: readonly SerializedFolder[],
  folderId: string | null,
): SerializedFolder[] {
  if (folderId === null) return [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const self = byId.get(folderId);
  if (!self) return [];
  return [...folderAncestors(parentMap(folders), folderId).map((id) => byId.get(id)), self].filter(
    (f): f is SerializedFolder => f !== undefined,
  );
}
