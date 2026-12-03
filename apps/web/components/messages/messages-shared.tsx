"use client";

import React from "react";
import type { ConversationView as ConversationSummary } from "@/lib/messages/messages";

export interface Person {
  id: string;
  displayName: string;
  username: string | null;
  /** Their own photo, when they uploaded one; initials otherwise. */
  photo?: string | null;
}

export type View =
  | { kind: "list" }
  | { kind: "thread"; conversationId: string }
  /** Writing to somebody with no conversation yet: it starts with the first message. */
  | { kind: "draft"; person: Person }
  | { kind: "new" };

export const TEAM_NAME = "Équipe CyberLearn";
export const LOAD_FAILED = "Les messages n'ont pas pu être chargés. Réessaie.";

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}` : name.slice(0, 2);
  return letters.toUpperCase() || "?";
}

/** The name a person is shown by: the display name, else the @handle, else `fallback`. */
export function personName(
  person: { displayName: string; username: string | null } | null | undefined,
  fallback: string,
): string {
  if (person == null) return fallback;
  if (person.displayName.trim() !== "") return person.displayName;
  return person.username ?? fallback;
}

export function Avatar({
  person,
  team,
}: {
  person: Person | null;
  team?: boolean;
}): React.JSX.Element {
  if (team === true || person === null) {
    return (
      <span className="msg-avatar msg-avatar-team" aria-hidden="true">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      </span>
    );
  }
  if (typeof person.photo === "string") {
    return (
      // A signed address of a private bucket, valid for a short while: not
      // something next/image can cache or optimise.
      // eslint-disable-next-line @next/next/no-img-element
      <img className="msg-avatar" src={person.photo} alt="" aria-hidden="true" />
    );
  }
  return (
    <span className="msg-avatar" aria-hidden="true">
      {initials(personName(person, "?"))}
    </span>
  );
}

export const sameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** "10:42" today, "hier", "lun." this week, "12/11" before. */
export function listTime(value: Date | string): string {
  const date = new Date(value);
  const now = new Date();
  if (sameDay(date, now)) {
    return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return "hier";
  if (now.getTime() - date.getTime() < 6 * 86_400_000) {
    return date.toLocaleDateString("fr-FR", { weekday: "short" });
  }
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
}

export function dayLabel(value: Date | string): string {
  const date = new Date(value);
  const now = new Date();
  if (sameDay(date, now)) return "Aujourd'hui";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return "Hier";
  return date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

export function nameOf(c: ConversationSummary): string {
  return c.kind === "TEAM" ? TEAM_NAME : personName(c.other, "Compte supprimé");
}

/** The team first, then the newest. */
export function ordered(list: readonly ConversationSummary[]): ConversationSummary[] {
  return [...list].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "TEAM" ? -1 : 1;
    return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
  });
}

export function ChatIcon(): React.JSX.Element {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4 5h16v11H9l-5 4z" />
    </svg>
  );
}

export function PenIcon(): React.JSX.Element {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4 20h4L19 9l-4-4L4 16z" />
    </svg>
  );
}

export function CloseIcon(): React.JSX.Element {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function BackIcon(): React.JSX.Element {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

export function DotsIcon(): React.JSX.Element {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="5" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="12" cy="19" r="1.8" />
    </svg>
  );
}

export function SendIcon(): React.JSX.Element {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4 12l16-8-6 16-3-7z" />
    </svg>
  );
}
