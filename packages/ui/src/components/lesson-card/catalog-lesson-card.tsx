"use client";

import type React from "react";
import type { DifficultyMeta } from "@cyberlearn/lib/content/vocabulary";
import {
  barsOf,
  DiffBars,
  STATUS_META,
  StatusIcon,
  type CategoryStyle,
  type LessonStatus,
} from "./lesson-card-icons";
import { seededCover } from "./seeded-cover";

/** Full marks in the accent, a pass in soft white, below half in amber. */
function quizScoreColor(score: { correct: number; total: number }): string {
  if (score.correct === score.total) return "var(--cosmetic-accent)";
  return score.correct * 2 >= score.total ? "var(--color-text-secondary)" : "var(--color-warning)";
}

export function CatalogLessonCard({
  title,
  description,
  catMeta,
  catLabel,
  CatIcon,
  diffMeta,
  status,
  durationMinutes,
  xpReward,
  refCode,
  coverSrc,
  currentSection,
  totalSections,
  quizScore,
}: {
  title: string;
  description?: string | undefined;
  catMeta: CategoryStyle;
  catLabel: string;
  CatIcon: () => React.ReactElement;
  diffMeta: DifficultyMeta;
  status: LessonStatus;
  durationMinutes?: number | undefined;
  xpReward: number;
  refCode?: string | undefined;
  coverSrc?: string | null | undefined;
  currentSection?: number | undefined;
  totalSections?: number | undefined;
  quizScore: { correct: number; total: number } | null;
}): React.ReactElement {
  const isCompleted = status === "COMPLETED";
  const isInProgress = status === "IN_PROGRESS";
  const statusMeta = STATUS_META[status];
  const decor = seededCover(refCode ?? title);

  const pct =
    totalSections !== undefined && totalSections > 0 && currentSection !== undefined
      ? Math.round((currentSection / totalSections) * 100)
      : 0;

  const cardBorder = isInProgress
    ? "color-mix(in srgb, var(--cosmetic-accent) 55%, transparent)"
    : "#303137";

  const cardBoxShadow = isInProgress ? "inset 3px 0 0 var(--cosmetic-accent)" : "none";

  return (
    <article
      style={{
        position: "relative",
        background: "#121418",
        border: `1px solid ${cardBorder}`,
        display: "flex",
        flexDirection: "column",
        height: "100%",
        overflow: "hidden",
        cursor: "pointer",
        transition: "border-color 180ms ease",
        boxShadow: cardBoxShadow,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = isInProgress ? "var(--cosmetic-accent)" : "#74767d";
        const bar = e.currentTarget.querySelector("[data-accent-bar]");
        if (bar instanceof HTMLElement && !isInProgress) bar.style.opacity = "0.6";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = cardBorder;
        const bar = e.currentTarget.querySelector("[data-accent-bar]");
        if (bar instanceof HTMLElement && !isInProgress) bar.style.opacity = "0";
      }}
    >
      <span
        data-accent-bar=""
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: isInProgress ? 3 : 2,
          background: isInProgress ? "var(--cosmetic-accent)" : catMeta.accent,
          opacity: isInProgress ? 1 : 0,
          transition: "opacity 180ms ease",
          pointerEvents: "none",
          zIndex: 4,
        }}
      />

      {isCompleted && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            width: 26,
            height: 26,
            display: "grid",
            placeItems: "center",
            background: "var(--cosmetic-accent)",
            color: "#0b0c0e",
            zIndex: 3,
          }}
        >
          <svg
            viewBox="0 0 16 16"
            width={12}
            height={12}
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 8 L7 12 L13 4" />
          </svg>
        </span>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 16px 10px",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "3px 9px",
            fontFamily: "var(--font-interface, var(--font-sans, sans-serif))",
            fontWeight: 600,
            fontSize: 12,
            border: `1px solid ${catMeta.tagBorder}`,
            color: catMeta.tagColor,
            background: catMeta.tagBg,
          }}
        >
          {catLabel}
        </span>

        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "3px 9px",
            fontFamily: "var(--font-interface, var(--font-sans, sans-serif))",
            fontWeight: 600,
            fontSize: 12,
            color: diffMeta.color,
            background: "#0b0c0e",
            border: "1px solid #303137",
            ...(isCompleted ? { marginRight: 32 } : {}),
          }}
        >
          <DiffBars filled={barsOf(diffMeta.level)} color={diffMeta.color} />
          <span>{diffMeta.label}</span>
        </span>
      </div>

      <div
        style={{
          position: "relative",
          aspectRatio: "16 / 9",
          margin: "0 16px",
          background: "#0b0c0e",
          border: "1px solid #303137",
          overflow: "hidden",
          display: "grid",
          placeItems: "center",
        }}
      >
        {coverSrc ? (
          <>
            {/* Plain <img>: signed URLs rotate and would churn Next's optimizer cache. */}
            <img
              src={coverSrc}
              alt=""
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                zIndex: 0,
              }}
            />
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                zIndex: 1,
                pointerEvents: "none",
                background:
                  "linear-gradient(180deg, color-mix(in srgb, #0b0c0e 55%, transparent) 0%, transparent 30%, transparent 68%, color-mix(in srgb, #0b0c0e 45%, transparent) 100%)",
              }}
            />
          </>
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 320 180"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 0 }}
          >
            <g
              transform={
                decor.mirror
                  ? `translate(320 ${String(decor.shiftY)}) scale(-1 1)`
                  : `translate(0 ${String(decor.shiftY)})`
              }
            >
              <g
                fill="none"
                stroke={catMeta.accent}
                strokeOpacity={0.18}
                strokeWidth={1}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {decor.faintTraces.map((d, i) => (
                  <path key={`f-${String(i)}`} d={d} />
                ))}
              </g>
              <g
                fill="none"
                stroke={catMeta.accent}
                strokeWidth={1}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={decor.accentOpacity}
              >
                {decor.accentTraces.map((d, i) => (
                  <path key={`a-${String(i)}`} d={d} />
                ))}
              </g>
              <g fill={catMeta.accent} opacity={0.3}>
                {decor.pads.map((p, i) => (
                  <rect key={`p-${String(i)}`} x={p.x} y={p.y} width={6} height={6} rx={0.5} />
                ))}
              </g>
              <g
                fill="var(--color-bg-sunken)"
                stroke={catMeta.accent}
                strokeWidth={0.8}
                opacity={0.36}
              >
                {decor.vias.map((v, i) => (
                  <circle key={`v-${String(i)}`} cx={v.x} cy={v.y} r={v.r} />
                ))}
              </g>
              <g fill={catMeta.accent} opacity={0.22}>
                {decor.dots.map((dt, i) => (
                  <circle key={`d-${String(i)}`} cx={dt.x} cy={dt.y} r={1.3} />
                ))}
              </g>
            </g>
          </svg>
        )}

        {refCode !== undefined && (
          <span
            style={{
              position: "absolute",
              top: 8,
              right: 8,
              fontFamily: "var(--font-mono, monospace)",
              fontSize: 11,
              color: "#aaa79f",
              zIndex: 2,
            }}
          >
            {refCode}
          </span>
        )}

        {!coverSrc && (
          <span
            style={{
              position: "relative",
              zIndex: 1,
              color: catMeta.accent,
            }}
            aria-hidden="true"
          >
            <CatIcon />
          </span>
        )}
      </div>

      <div
        style={{
          padding: "16px 16px 18px",
          display: "flex",
          flexDirection: "column",
          gap: 8,
          flex: 1,
        }}
      >
        <h3
          style={{
            fontFamily: "var(--font-display, sans-serif)",
            fontWeight: 700,
            fontSize: 17,
            lineHeight: 1.2,
            letterSpacing: "-0.01em",
            color: "var(--color-text-primary)",
            margin: 0,
          }}
        >
          {title}
        </h3>
        {description !== undefined && (
          <p
            style={{
              fontFamily: "var(--font-body, sans-serif)",
              fontSize: 13,
              lineHeight: 1.5,
              color: "var(--color-text-secondary)",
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
      </div>

      {isInProgress &&
        totalSections !== undefined &&
        totalSections > 0 &&
        currentSection !== undefined && (
          <div style={{ padding: "0 16px 14px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontFamily: "var(--font-interface, var(--font-sans, sans-serif))",
                fontSize: 12,
                color: "#aaa79f",
                marginBottom: 6,
              }}
            >
              <span>
                <b style={{ color: "#f4f2ed", fontWeight: 700 }}>
                  {currentSection}/{totalSections}
                </b>
                {" sections"}
              </span>
              <span>{pct}%</span>
            </div>
            <div
              style={{
                position: "relative",
                height: 4,
                background: "#303137",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${String(pct)}%`,
                  background: "var(--cosmetic-accent)",
                }}
              />
            </div>
          </div>
        )}

      <div
        style={{
          marginTop: "auto",
          padding: "12px 16px",
          borderTop: "1px solid #303137",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          fontFamily: "var(--font-interface, var(--font-sans, sans-serif))",
          fontSize: 12,
          color: "#aaa79f",
        }}
      >
        <span
          style={{
            color: "var(--cosmetic-accent)",
            fontFamily: "var(--font-mono, monospace)",
            fontWeight: 700,
          }}
        >
          +{xpReward} XP
        </span>

        {durationMinutes !== undefined && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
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
            {durationMinutes} min
          </span>
        )}

        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            color: statusMeta.color,
          }}
        >
          <StatusIcon status={status} />
          {statusMeta.label}
          {quizScore !== null && (
            <span
              title={`Quiz : ${String(quizScore.correct)} bonne${quizScore.correct > 1 ? "s" : ""} réponse${quizScore.correct > 1 ? "s" : ""} sur ${String(quizScore.total)}`}
              style={{
                marginLeft: 4,
                padding: "1px 6px",
                border: `1px solid color-mix(in srgb, ${quizScoreColor(quizScore)} 40%, transparent)`,
                color: quizScoreColor(quizScore),
                fontFamily: "var(--font-mono, monospace)",
                fontWeight: 700,
              }}
            >
              <span className="sr-only">Quiz : </span>
              {quizScore.correct}/{quizScore.total}
            </span>
          )}
        </span>
      </div>
    </article>
  );
}
