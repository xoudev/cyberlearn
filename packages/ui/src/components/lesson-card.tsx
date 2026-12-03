"use client";

import type { ReactNode } from "react";
import type React from "react";
import { DIFFICULTY_META, isContentCategory } from "@cyberlearn/lib/content/vocabulary";
import { CatalogLessonCard } from "./lesson-card/catalog-lesson-card";
import { CompactLessonCard } from "./lesson-card/compact-lesson-card";
import {
  CAT_ICONS,
  catStyle,
  type LessonCategory,
  type LessonDifficulty,
  type LessonStatus,
} from "./lesson-card/lesson-card-icons";

export type { LessonCategory, LessonDifficulty, LessonStatus };

export interface LessonCardProps {
  title: string;
  slug: string;
  difficulty: LessonDifficulty;
  category: string;
  durationMinutes?: number | undefined;
  xpReward: number;
  status?: LessonStatus | undefined;
  description?: string | undefined;
  refCode?: string | undefined;
  /** Resolved cover image src (signed URL). When set, replaces the seeded circuit backdrop. */
  coverSrc?: string | null | undefined;
  currentSection?: number | undefined;
  totalSections?: number | undefined;
  /**
   * A completed lesson's quiz score, right answers out of its quizzes. Shown
   * beside "Terminé" on the catalogue card; absent for a lesson without
   * quizzes, or completed before answers were recorded.
   */
  quizScore?: { correct: number; total: number } | null | undefined;
  /** "catalog" = full card with cover; "compact" = minimal list card */
  variant?: "catalog" | "compact" | undefined;
  /** Client-only: wrap with arbitrary JSX. Cannot be passed from Server Components - use <Link><LessonCard /></Link> pattern instead. */
  wrapper?: ((children: ReactNode) => ReactNode) | undefined;
  className?: string | undefined;
}

export function LessonCard({
  title,
  description,
  difficulty,
  category,
  durationMinutes,
  xpReward,
  status = "NOT_STARTED",
  refCode,
  coverSrc,
  currentSection,
  totalSections,
  quizScore,
  variant = "compact",
  wrapper,
}: LessonCardProps): React.ReactElement {
  const catKey: LessonCategory = isContentCategory(category) ? category : "DEV";
  const catMeta = catStyle(catKey);
  const CatIcon = CAT_ICONS[catKey];
  const diffMeta = DIFFICULTY_META[difficulty];

  const card =
    variant === "catalog" ? (
      <CatalogLessonCard
        title={title}
        catMeta={catMeta}
        catLabel={catMeta.label}
        CatIcon={CatIcon}
        diffMeta={diffMeta}
        status={status}
        xpReward={xpReward}
        {...(description !== undefined ? { description } : {})}
        {...(durationMinutes !== undefined ? { durationMinutes } : {})}
        {...(refCode !== undefined ? { refCode } : {})}
        coverSrc={coverSrc ?? null}
        {...(currentSection !== undefined ? { currentSection } : {})}
        {...(totalSections !== undefined ? { totalSections } : {})}
        quizScore={status === "COMPLETED" ? (quizScore ?? null) : null}
      />
    ) : (
      <CompactLessonCard
        title={title}
        catMeta={catMeta}
        diffMeta={diffMeta}
        status={status}
        xpReward={xpReward}
        {...(durationMinutes !== undefined ? { durationMinutes } : {})}
        {...(description !== undefined ? { description } : {})}
      />
    );

  return wrapper ? <>{wrapper(card)}</> : card;
}
