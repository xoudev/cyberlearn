import React from "react";
import { trimHyphens } from "@cyberlearn/lib/slug";

export interface AvailableLesson {
  id: string;
  refCode: string;
  title: string;
  category: string;
  difficulty: string;
  estimatedMinutes: number;
  xpReward: number;
}

export interface PathData {
  id: string;
  refCode: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  track: string;
  difficulty: string;
  estimatedHours: number;
  coverImageUrl: string;
  status: string;
}

export interface PathFormState {
  error?: string;
  fieldErrors?: Record<string, string | undefined>;
}

export interface DragState {
  dragId: string | null;
  overId: string | null;
}

export const BORDER = "var(--a-border-2)";
export const ACCENT = "var(--a-accent)";
export const UI_FONT = "var(--font-sans)";
export const CODE_FONT = "var(--font-mono)";

export const SITE_HOST = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://cyberlearn.fr").replace(
  /^https?:\/\//,
  "",
);

export const BASE_INPUT: React.CSSProperties = {
  width: "100%",
  background: "var(--a-surface)",
  border: `1px solid ${BORDER}`,
  color: "var(--a-fg)",
  fontFamily: UI_FONT,
  fontSize: 13,
  minHeight: 44,
  padding: "12px 14px",
  boxSizing: "border-box",
};

export const CAT_CHIPS: Record<string, { color: string; border: string }> = {
  CYBERSEC: { color: "var(--color-category-cybersec)", border: "var(--a-border-2)" },
  NETWORK: { color: "var(--color-category-network)", border: "var(--a-border-2)" },
  DEV: { color: "var(--color-category-dev)", border: "var(--a-border-2)" },
};

export const DIFF_DIAMONDS: Record<string, number> = {
  BEGINNER: 1,
  INTERMEDIATE: 2,
  ADVANCED: 3,
  EXPERT: 4,
};

const ACCENT_MAP: Record<string, string> = {
  à: "a",
  â: "a",
  ä: "a",
  á: "a",
  ã: "a",
  é: "e",
  è: "e",
  ê: "e",
  ë: "e",
  î: "i",
  ï: "i",
  í: "i",
  ì: "i",
  ô: "o",
  ö: "o",
  ó: "o",
  ò: "o",
  õ: "o",
  ù: "u",
  û: "u",
  ü: "u",
  ú: "u",
  ç: "c",
  ñ: "n",
  ý: "y",
  ÿ: "y",
};

/** Slugify a title into a URL slug matching the server rule /^[a-z0-9-]+$/. */
export function slugifyPathTitle(input: string): string {
  const folded = input
    .toLowerCase()
    .split("")
    .map((c) => ACCENT_MAP[c] ?? c)
    .join("")
    .replace(/[^a-z0-9]+/g, "-");
  return trimHyphens(folded);
}

export function difficultyDiamonds(difficulty: string): React.ReactElement {
  const n = DIFF_DIAMONDS[difficulty] ?? 1;
  return (
    <span style={{ letterSpacing: "-0.05em", color: "var(--a-muted)" }}>
      {"◆".repeat(n)}
      <span style={{ color: "var(--a-muted)" }}>{"◇".repeat(4 - n)}</span>
    </span>
  );
}

export function PathFieldLabel({
  children,
  htmlFor,
  hint,
  req,
}: {
  children: React.ReactNode;
  htmlFor?: string;
  hint?: string;
  req?: boolean;
}): React.ReactElement {
  return (
    <label
      htmlFor={htmlFor}
      className="a-label"
      style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
    >
      {children}
      {req && <span style={{ color: "var(--a-danger)" }}>*</span>}
      {hint && (
        <span
          style={{
            fontWeight: 500,
            fontSize: 12,
            color: "var(--a-muted)",
            marginLeft: "auto",
          }}
        >
          {hint}
        </span>
      )}
    </label>
  );
}

export function PathFieldHelp({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <span style={{ fontFamily: UI_FONT, fontSize: 12, color: "var(--a-muted)" }}>{children}</span>
  );
}

export function PathFieldErr({ msg }: { msg?: string | undefined }): React.ReactElement | null {
  return msg ? (
    <span role="alert" style={{ fontFamily: UI_FONT, fontSize: 12, color: "var(--a-danger)" }}>
      {msg}
    </span>
  ) : null;
}
