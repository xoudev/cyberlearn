"use client";

import { useCallback, useEffect, useState } from "react";
import { SECTION_PARAM } from "@cyberlearn/lib/revisions/passage";

export type ReadingSize = "sm" | "md" | "lg";
export type ReadingSpacing = "normal" | "relaxed";

export interface ReadingComfort {
  size: ReadingSize;
  spacing: ReadingSpacing;
  readableFont: boolean;
}

export const DEFAULT_READING_COMFORT: ReadingComfort = {
  size: "md",
  spacing: "normal",
  readableFont: false,
};

const STORAGE_KEY = "cl:reading-comfort:v1";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function getStore(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isSize(v: unknown): v is ReadingSize {
  return v === "sm" || v === "md" || v === "lg";
}

function isSpacing(v: unknown): v is ReadingSpacing {
  return v === "normal" || v === "relaxed";
}

export function readReadingComfort(store: StorageLike | null): ReadingComfort {
  try {
    const raw = store?.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_READING_COMFORT;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_READING_COMFORT;
    const obj = parsed as Record<string, unknown>;
    return {
      size: isSize(obj.size) ? obj.size : DEFAULT_READING_COMFORT.size,
      spacing: isSpacing(obj.spacing) ? obj.spacing : DEFAULT_READING_COMFORT.spacing,
      readableFont: typeof obj.readableFont === "boolean" ? obj.readableFont : false,
    };
  } catch {
    return DEFAULT_READING_COMFORT;
  }
}

export function writeReadingComfort(store: StorageLike | null, pref: ReadingComfort): void {
  try {
    if (
      pref.size === DEFAULT_READING_COMFORT.size &&
      pref.spacing === DEFAULT_READING_COMFORT.spacing &&
      pref.readableFont === DEFAULT_READING_COMFORT.readableFont
    ) {
      store?.removeItem(STORAGE_KEY);
    } else {
      store?.setItem(STORAGE_KEY, JSON.stringify(pref));
    }
  } catch {
    // Storage unavailable: keep the choice for this visit only.
  }
}

export function applyReadingComfort(root: HTMLElement | null, pref: ReadingComfort): void {
  if (!root) return;
  if (pref.size === DEFAULT_READING_COMFORT.size) root.removeAttribute("data-reading-size");
  else root.setAttribute("data-reading-size", pref.size);

  if (pref.spacing === DEFAULT_READING_COMFORT.spacing) {
    root.removeAttribute("data-reading-spacing");
  } else {
    root.setAttribute("data-reading-spacing", pref.spacing);
  }

  if (pref.readableFont) root.setAttribute("data-reading-font", "readable");
  else root.removeAttribute("data-reading-font");
}

/** Builds a direct shareable URL pointing to a specific lesson section and heading anchor. */
export function sectionShareUrl(
  origin: string,
  pathname: string,
  stepIndex: number,
  sectionId: string,
): string {
  const query = `${SECTION_PARAM}=${String(stepIndex + 1)}`;
  const hash = sectionId ? `#${encodeURIComponent(sectionId)}` : "";
  return `${origin}${pathname}?${query}${hash}`;
}

export function useReadingComfort(): {
  comfort: ReadingComfort;
  update: (patch: Partial<ReadingComfort>) => void;
  reset: () => void;
  isDefault: boolean;
} {
  const [comfort, setComfort] = useState<ReadingComfort>(DEFAULT_READING_COMFORT);

  useEffect(() => {
    const loaded = readReadingComfort(getStore());
    setComfort(loaded);
    applyReadingComfort(document.documentElement, loaded);
  }, []);

  const update = useCallback((patch: Partial<ReadingComfort>) => {
    setComfort((prev) => {
      const next: ReadingComfort = { ...prev, ...patch };
      writeReadingComfort(getStore(), next);
      applyReadingComfort(document.documentElement, next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setComfort(DEFAULT_READING_COMFORT);
    writeReadingComfort(getStore(), DEFAULT_READING_COMFORT);
    applyReadingComfort(document.documentElement, DEFAULT_READING_COMFORT);
  }, []);

  const isDefault =
    comfort.size === DEFAULT_READING_COMFORT.size &&
    comfort.spacing === DEFAULT_READING_COMFORT.spacing &&
    !comfort.readableFont;

  return { comfort, update, reset, isDefault };
}
