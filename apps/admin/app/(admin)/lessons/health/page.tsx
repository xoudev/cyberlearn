import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { lessonQuizRepository } from "@cyberlearn/db";
import { rankLessonsToRework, type LessonReworkSignal } from "@cyberlearn/lib/quiz/dropoff";
import { KpiCard, PageHeader, Tag } from "../../_components/admin-ui";
import { DataGrid, type GridRow } from "../../_components/data-grid";
import {
  LESSON_HEALTH_COLUMNS,
  LESSON_HEALTH_HEADER,
  LESSON_HEALTH_KPI_LABELS,
} from "../_components/lesson-headers";
import { requireAdminPage } from "@/lib/auth";

export const metadata: Metadata = { title: "Leçons à retravailler" };

function signalTone(signal: LessonReworkSignal): "danger" | "warning" | "info" {
  if (signal === "Signalements" || signal === "Note basse") return "danger";
  if (signal === "Abandon élevé") return "warning";
  return "info";
}

export default async function LessonsHealthPage(): Promise<React.ReactElement> {
  await requireAdminPage();
  const raw = await lessonQuizRepository.catalogHealthRows(new Date());
  const ranked = rankLessonsToRework(raw);

  const flagged = ranked.filter((r) => r.priorityScore > 0);
  const totalReports = ranked.reduce((sum, r) => sum + r.openReports, 0);
  const highAbandon = ranked.filter(
    (r) => r.started >= 3 && r.abandonmentPct !== null && r.abandonmentPct >= 25,
  ).length;
  const lowRated = ranked.filter(
    (r) => r.ratingCount >= 2 && r.averageRating !== null && r.averageRating < 4.0,
  ).length;

  const muted: React.CSSProperties = { color: "var(--a-muted)" };

  const rows: GridRow[] = ranked.map((item): GridRow => {
    const abandonWarn = item.started >= 3 && (item.abandonmentPct ?? 0) >= 25;
    const quizWarn = item.quizAnswers >= 5 && (item.quizSuccessPct ?? 100) < 55;
    const ratingWarn = item.ratingCount >= 2 && (item.averageRating ?? 5) < 4.0;
    return {
      id: item.id,
      cells: [
        <div key="title" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Link href={`/lessons/${item.id}`} className="a-link">
            {item.title}
          </Link>
          <span className="mono" style={{ ...muted, fontSize: 11 }}>
            {item.category} · {item.started} inscrit{item.started > 1 ? "s" : ""}
          </span>
        </div>,
        <div key="signals" style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {item.signals.length === 0 ? (
            <span style={muted}>OK</span>
          ) : (
            item.signals.map((sig) => (
              <Tag key={sig} tone={signalTone(sig)}>
                {sig}
              </Tag>
            ))
          )}
        </div>,
        <span
          key="abandon"
          className="mono"
          style={{ color: abandonWarn ? "var(--a-warning)" : undefined }}
        >
          {item.abandonmentPct === null ? (
            <span style={muted}>-</span>
          ) : (
            `${String(item.abandonmentPct)} %`
          )}
        </span>,
        <span
          key="quiz"
          className="mono"
          style={{ color: quizWarn ? "var(--a-danger)" : undefined }}
        >
          {item.quizSuccessPct === null ? (
            <span style={muted}>-</span>
          ) : (
            `${String(item.quizSuccessPct)} %`
          )}
        </span>,
        <span
          key="rating"
          className="mono"
          style={{ color: ratingWarn ? "var(--a-danger)" : undefined }}
        >
          {item.averageRating === null || item.ratingCount === 0 ? (
            <span style={muted}>-</span>
          ) : (
            `${item.averageRating.toFixed(1)} (${String(item.ratingCount)})`
          )}
        </span>,
        <span
          key="reports"
          className="mono"
          style={{ color: item.openReports > 0 ? "var(--a-danger)" : undefined }}
        >
          {item.openReports > 0 ? item.openReports : <span style={muted}>0</span>}
        </span>,
        <div
          key="actions"
          style={{ display: "inline-flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}
        >
          <Link href={`/lessons/${item.id}/progress`} className="a-btn a-btn--ghost a-btn--sm">
            Entonnoir
          </Link>
          <Link href={`/lessons/${item.id}`} className="a-btn a-btn--ghost a-btn--sm">
            Studio
          </Link>
        </div>,
      ],
      search: `${item.title} ${item.slug} ${item.category} ${item.signals.join(" ")}`.toLowerCase(),
      sort: [
        item.title,
        item.priorityScore,
        item.abandonmentPct ?? -1,
        item.quizSuccessPct ?? 101,
        item.averageRating ?? 6,
        item.openReports,
        item.priorityScore,
      ],
      facets: [item.priorityScore > 0 ? "rework" : "healthy", item.category],
    };
  });

  return (
    <main className="a-page">
      <PageHeader
        crumbs={LESSON_HEALTH_HEADER.crumbs}
        title={LESSON_HEALTH_HEADER.title}
        description={LESSON_HEALTH_HEADER.description}
      />

      <div className="a-kpi-grid">
        <KpiCard
          label={LESSON_HEALTH_KPI_LABELS[0]}
          value={String(flagged.length)}
          tone={flagged.length > 0 ? "warning" : "accent"}
          delta={`sur ${String(ranked.length)} publiées`}
        />
        <KpiCard
          label={LESSON_HEALTH_KPI_LABELS[1]}
          value={String(totalReports)}
          tone={totalReports > 0 ? "danger" : "neutral"}
        />
        <KpiCard
          label={LESSON_HEALTH_KPI_LABELS[2]}
          value={String(highAbandon)}
          tone={highAbandon > 0 ? "warning" : "neutral"}
        />
        <KpiCard
          label={LESSON_HEALTH_KPI_LABELS[3]}
          value={String(lowRated)}
          tone={lowRated > 0 ? "danger" : "neutral"}
        />
      </div>

      <DataGrid
        columns={LESSON_HEALTH_COLUMNS}
        rows={rows}
        searchPlaceholder="Filtrer par titre, catégorie ou signal…"
        facets={[
          {
            label: "État",
            options: [
              { value: "rework", label: "À retravailler" },
              { value: "healthy", label: "Saine" },
            ],
          },
          {
            label: "Catégorie",
            options: [
              { value: "CYBERSEC", label: "Cybersécurité" },
              { value: "DEV", label: "Développement" },
              { value: "NETWORK", label: "Réseau" },
            ],
          },
        ]}
        emptyTitle="Aucune leçon publiée dans le catalogue."
      />
    </main>
  );
}
