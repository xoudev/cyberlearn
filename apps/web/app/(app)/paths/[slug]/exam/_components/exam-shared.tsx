"use client";

import React, { useSyncExternalStore } from "react";
import type { StartQuizResult, SubmitQuizResult } from "../../_actions/quiz-actions";

export type Question = NonNullable<StartQuizResult["questions"]>[number];
export type ReviewItem = NonNullable<SubmitQuizResult["results"]>[number];

export const OPTION_KEYS = ["A", "B", "C", "D", "E", "F"];

export function fmtClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function subscribeNever(): () => void {
  return () => undefined;
}

/**
 * False on the server and while hydrating, true after. A date on the reader's
 * clock is written once this is true: the server knows neither their zone nor
 * when the page will be read.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

export const IcoShield = (
  <svg
    width="13"
    height="13"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M8 2 L13 4 V8 C13 11 10.8 13 8 14 C5.2 13 3 11 3 8 V4 Z" />
  </svg>
);

export const IcoArrowRight = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 8 H13 M9 4 L13 8 L9 12" />
  </svg>
);

export const IcoArrowLeft = (
  <svg
    width="14"
    height="14"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M13 8 H3 M7 4 L3 8 L7 12" />
  </svg>
);

export const IcoNext = (
  <svg
    width="14"
    height="14"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 8 H13 M9 4 L13 8 L9 12" />
  </svg>
);

export const IcoCheck = (
  <svg
    width="18"
    height="18"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 8 L7 12 L13 4" />
  </svg>
);

export const IcoClock = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="10" cy="11" r="6.4" />
    <path d="M10 8 V11 L12.2 12.6" />
    <path d="M7.7 3.5 H12.3" />
  </svg>
);
