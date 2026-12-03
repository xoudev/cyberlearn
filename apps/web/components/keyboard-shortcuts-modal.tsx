"use client";

// "use client" justification: listens for the global `?` keyboard shortcut and
// manages the open/close state of the cheat-sheet modal.

import React, { useEffect, useState } from "react";
import { ModalShell } from "@cyberlearn/ui";

export const OPEN_SHORTCUTS_EVENT = "cyberlearn:open-shortcuts";

export function openShortcutsModal(): void {
  window.dispatchEvent(new CustomEvent(OPEN_SHORTCUTS_EVENT));
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest("input, textarea, select, [contenteditable='true'], [contenteditable='']")) {
    return true;
  }
  return Boolean(target.closest(".cm-editor, .monaco-editor"));
}

interface ShortcutGroup {
  title: string;
  items: readonly { keys: readonly string[]; label: string }[];
}

const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    title: "Navigation globale",
    items: [
      { keys: ["Ctrl / ⌘", "K"], label: "Ouvrir la recherche globale" },
      { keys: ["?"], label: "Afficher ou fermer cette aide" },
      { keys: ["Échap"], label: "Fermer une fenêtre ou un tiroir" },
    ],
  },
  {
    title: "En leçon",
    items: [
      { keys: ["Alt", "←"], label: "Section précédente" },
      { keys: ["Alt", "→"], label: "Section suivante" },
      { keys: ["N"], label: "Ouvrir ou fermer mes notes" },
      { keys: ["P"], label: "Ouvrir ou fermer le plan de la leçon" },
      { keys: ["F"], label: "Activer ou quitter le mode focus" },
    ],
  },
  {
    title: "Bloc-notes et ateliers",
    items: [
      { keys: ["/"], label: "Chercher dans mes notes" },
      { keys: ["Ctrl / ⌘", "Entrée"], label: "Exécuter une requête SQL ou un exercice" },
    ],
  },
];

export function KeyboardShortcutsModal(): React.JSX.Element {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== "?") return;
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      setOpen((prev) => !prev);
    };
    const onCustomOpen = (): void => {
      setOpen(true);
    };
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_SHORTCUTS_EVENT, onCustomOpen);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_SHORTCUTS_EVENT, onCustomOpen);
    };
  }, []);

  return (
    <ModalShell
      open={open}
      onClose={() => {
        setOpen(false);
      }}
      eyebrow="Clavier"
      title="Raccourcis clavier"
      maxWidth={560}
    >
      <div className="shortcuts-modal">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.title} className="shortcuts-modal__group">
            <h3>{group.title}</h3>
            <dl className="shortcuts-modal__list">
              {group.items.map((item) => (
                <div key={item.label} className="shortcuts-modal__row">
                  <dt>{item.label}</dt>
                  <dd>
                    {item.keys.map((key, idx) => (
                      <React.Fragment key={key}>
                        {idx > 0 ? <span className="shortcuts-modal__plus">+</span> : null}
                        <kbd>{key}</kbd>
                      </React.Fragment>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </ModalShell>
  );
}
