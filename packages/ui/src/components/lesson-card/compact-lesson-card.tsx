"use client";

import type React from "react";
import type { DifficultyMeta } from "@cyberlearn/lib/content/vocabulary";
import type { CategoryStyle, LessonStatus } from "./lesson-card-icons";

export function CompactLessonCard({
  title,
  description,
  catMeta,
  diffMeta,
  status,
  durationMinutes,
  xpReward,
}: {
  title: string;
  description?: string | undefined;
  catMeta: CategoryStyle;
  diffMeta: DifficultyMeta;
  status: LessonStatus;
  durationMinutes?: number | undefined;
  xpReward: number;
}): React.ReactElement {
  const isCompleted = status === "COMPLETED";
  const isInProgress = status === "IN_PROGRESS";

  return (
    <div
      className="card"
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: 16,
        minHeight: 140,
        borderLeft: `3px solid ${catMeta.accent}`,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          right: 12,
          top: 12,
          width: 8,
          height: 8,
          background: isCompleted ? "var(--cosmetic-accent)" : isInProgress ? "#f4f2ed" : "#303137",
        }}
      />

      <h3
        style={{
          fontFamily: "var(--font-display, sans-serif)",
          fontWeight: 600,
          fontSize: 14,
          lineHeight: 1.35,
          color: "var(--color-text-primary)",
          margin: 0,
          paddingRight: 20,
          display: "-webkit-box",
          WebkitLineClamp: 2,
          // eslint-disable-next-line @typescript-eslint/no-deprecated -- -webkit-line-clamp only clamps inside a vertical -webkit-box; the standard line-clamp has no support yet
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
        }}
      >
        {title}
      </h3>

      {description !== undefined && (
        <p
          style={{
            fontFamily: "var(--font-body, sans-serif)",
            fontSize: 12,
            lineHeight: 1.5,
            color: "var(--color-text-muted)",
            margin: 0,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            // eslint-disable-next-line @typescript-eslint/no-deprecated -- -webkit-line-clamp only clamps inside a vertical -webkit-box; the standard line-clamp has no support yet
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {description}
        </p>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span
          style={{
            padding: "2px 8px",
            fontFamily: "var(--font-interface, var(--font-sans, sans-serif))",
            fontSize: 12,
            fontWeight: 600,
            color: diffMeta.color,
            background: "#0b0c0e",
            border: "1px solid #303137",
          }}
        >
          {diffMeta.label}
        </span>
        <span
          style={{
            padding: "2px 8px",
            fontFamily: "var(--font-interface, var(--font-sans, sans-serif))",
            fontSize: 12,
            fontWeight: 600,
            color: catMeta.tagColor,
            background: catMeta.tagBg,
            border: `1px solid ${catMeta.tagBorder}`,
          }}
        >
          {catMeta.label}
        </span>
      </div>

      <div style={{ flex: 1 }} />

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          borderTop: "1px solid #303137",
          paddingTop: 10,
          fontFamily: "var(--font-interface, var(--font-sans, sans-serif))",
          fontSize: 12,
          color: "#aaa79f",
        }}
      >
        {durationMinutes !== undefined && (
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <svg
              viewBox="0 0 16 16"
              width={11}
              height={11}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="8" cy="8" r="6" />
              <path d="M8 4 V8 L11 10" />
            </svg>
            <span style={{ color: "var(--color-text-secondary)" }}>{durationMinutes} min</span>
          </span>
        )}
        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <svg
            viewBox="0 0 16 16"
            width={11}
            height={11}
            fill="none"
            stroke="var(--cosmetic-accent)"
            strokeWidth={1.6}
          >
            <polygon points="8,2 10,6 14.5,6.5 11,10 12,14.5 8,12 4,14.5 5,10 1.5,6.5 6,6" />
          </svg>
          <span
            style={{
              color: "var(--cosmetic-accent)",
              fontFamily: "var(--font-mono, monospace)",
              fontWeight: 700,
            }}
          >
            {xpReward} XP
          </span>
        </span>
      </div>
    </div>
  );
}
