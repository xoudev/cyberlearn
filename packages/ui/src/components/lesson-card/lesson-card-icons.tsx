"use client";

import type { CSSProperties } from "react";
import type React from "react";
import {
  CATEGORY_META,
  type ContentCategory,
  type ContentDifficulty,
} from "@cyberlearn/lib/content/vocabulary";

export type LessonDifficulty = ContentDifficulty;
export type LessonStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
export type LessonCategory = ContentCategory;

export interface CategoryStyle {
  label: string;
  accent: string;
  glow: string;
  tagColor: string;
  tagBg: string;
  tagBorder: string;
}

/** The card's colours for a category, all from its one: the accent, a glow, a tag. */
export function catStyle(key: LessonCategory): CategoryStyle {
  const { short, color } = CATEGORY_META[key];
  return {
    label: short.toUpperCase(),
    accent: color,
    glow: `color-mix(in srgb, ${color} 25%, transparent)`,
    tagColor: color,
    tagBg: `color-mix(in srgb, ${color} 9%, transparent)`,
    tagBorder: `color-mix(in srgb, ${color} 42%, transparent)`,
  };
}

/** Three bars: the fourth level lights them all, like the third. */
export function barsOf(level: number): number {
  return Math.min(3, level);
}

export const STATUS_META = {
  NOT_STARTED: { label: "Commencer", color: "#aaa79f" },
  IN_PROGRESS: { label: "En cours", color: "var(--cosmetic-accent)" },
  COMPLETED: { label: "Terminé", color: "var(--color-state-success, #62d4a1)" },
} satisfies Record<LessonStatus, { label: string; color: string }>;

const SVG_BASE: CSSProperties = { display: "block" };
const iconStroke = {
  fill: "none" as const,
  strokeWidth: 1.4,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function IconDev(): React.ReactElement {
  return (
    <svg
      viewBox="0 0 64 64"
      width={64}
      height={64}
      style={SVG_BASE}
      stroke="currentColor"
      {...iconStroke}
    >
      <path d="M22 20 L8 32 L22 44" />
      <path d="M42 20 L56 32 L42 44" />
      <path d="M36 14 L28 50" />
    </svg>
  );
}

function IconCyber(): React.ReactElement {
  return (
    <svg
      viewBox="0 0 64 64"
      width={64}
      height={64}
      style={SVG_BASE}
      stroke="currentColor"
      {...iconStroke}
    >
      <path d="M32 6 L52 14 V32 C52 44 42 52 32 58 C22 52 12 44 12 32 V14 Z" />
      <path d="M24 32 L30 38 L42 24" />
    </svg>
  );
}

function IconNetwork(): React.ReactElement {
  return (
    <svg
      viewBox="0 0 64 64"
      width={64}
      height={64}
      style={SVG_BASE}
      stroke="currentColor"
      {...iconStroke}
    >
      <circle cx="32" cy="14" r="4" />
      <circle cx="14" cy="48" r="4" />
      <circle cx="50" cy="48" r="4" />
      <path d="M32 18 L14 44" />
      <path d="M32 18 L50 44" />
      <path d="M18 48 L46 48" />
    </svg>
  );
}

export const CAT_ICONS = {
  DEV: IconDev,
  CYBERSEC: IconCyber,
  NETWORK: IconNetwork,
} satisfies Record<LessonCategory, () => React.ReactElement>;

export function DiffBars({ filled, color }: { filled: number; color: string }): React.ReactElement {
  return (
    <span style={{ display: "inline-flex", gap: 2, alignItems: "center" }}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          style={{ width: 3, height: 8, background: i <= filled ? color : "#303137" }}
        />
      ))}
    </span>
  );
}

export function StatusIcon({ status }: { status: LessonStatus }): React.ReactElement {
  const s = {
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  if (status === "COMPLETED") {
    return (
      <svg viewBox="0 0 16 16" width={12} height={12} {...s}>
        <path d="M3 8 L7 12 L13 4" />
      </svg>
    );
  }
  if (status === "IN_PROGRESS") {
    return (
      <svg viewBox="0 0 16 16" width={12} height={12} {...s}>
        <circle cx="8" cy="8" r="6" />
        <path d="M8 4 V8 L11 10" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" width={12} height={12} {...s}>
      <path d="M4 3 V13 L12 8 Z" />
    </svg>
  );
}
