import type { ImportValidationResult, LessonUpdatePreview } from "@cyberlearn/types";

export const EXAMPLE_MDX = `---
refCode: CL-LSN-001-V01
slug: introduction-example
title: Exemple de leçon
description: Une leçon d'exemple pour tester l'import.
category: DEV
difficulty: BEGINNER
estimatedMinutes: 10
xpReward: 50
prerequisites: []
---

# Introduction

Contenu de la leçon en Markdown/MDX...

\`\`\`javascript
console.log("Hello, CyberLearn!");
\`\`\`
`;

export const MAX_FILES = 30;
// Mirror of the server-side aggregate cap (BATCH_MAX_TOTAL_BYTES).
export const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

export const STATUS_LABEL: Record<string, string> = {
  PUBLISHED: "publiée",
  DRAFT: "brouillon",
  ARCHIVED: "archivée",
};

/** Shown once a lesson that had a studio draft open is updated from its file. */
export const DRAFT_KEPT_WARNING =
  "Le brouillon ouvert dans le studio est gardé tel quel : le studio signale que la leçon a changé depuis, et sa publication remplacerait ce contenu.";

export interface BatchFile {
  name: string;
  content: string;
  validation: ImportValidationResult | null;
  /** Written: imported as a new DRAFT, or an existing lesson updated from it. */
  imported: { lessonId: string; warnings: string[]; updated: boolean } | null;
}

/** Where the update of the selected file stands, once its differences are shown. */
export type UpdateStep =
  | { step: "confirm" }
  | { step: "running" }
  | { step: "failed"; message: string; details: string[] };

export function readAsBatchFile(file: File): Promise<BatchFile> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      // SAFETY: readAsText guarantees a string result (or null), never ArrayBuffer.
      const content = (ev.target?.result as string | null) ?? "";
      resolve({ name: file.name.trim(), content, validation: null, imported: null });
    };
    reader.onerror = () => {
      reject(new Error(file.name));
    };
    reader.readAsText(file, "utf-8");
  });
}

/** The update states without those of these files: theirs start over. */
export function withoutKeys(
  states: Record<string, UpdateStep>,
  names: readonly string[],
): Record<string, UpdateStep> {
  return Object.fromEntries(Object.entries(states).filter(([name]) => !names.includes(name)));
}

/** A file validated as an update of a lesson already in the database. */
export function updateOf(file: BatchFile | undefined): LessonUpdatePreview | null {
  if (!file || file.imported || file.validation?.valid !== true) return null;
  return file.validation.update ?? null;
}

export function isUnchanged(update: LessonUpdatePreview): boolean {
  // The counts, not the passages: a content too changed to compare has none.
  return update.fields.length === 0 && update.added + update.removed === 0;
}

/** What the batch has written so far: new lessons, and lessons brought up to date. */
export function writtenSummary(files: readonly BatchFile[]): string {
  const created = files.filter((f) => f.imported && !f.imported.updated).length;
  const updated = files.filter((f) => f.imported?.updated === true).length;
  return [
    created > 0 ? `${String(created)} importée${created > 1 ? "s" : ""}` : null,
    updated > 0 ? `${String(updated)} mise${updated > 1 ? "s" : ""} à jour` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" · ");
}
