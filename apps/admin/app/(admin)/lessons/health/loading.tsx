import React from "react";
import { PageHeader } from "../../_components/admin-ui";
import { DataGridSkeleton, KpiGridSkeleton } from "../../_components/data-grid-skeleton";
import {
  LESSON_HEALTH_COLUMNS,
  LESSON_HEALTH_HEADER,
  LESSON_HEALTH_KPI_LABELS,
} from "../_components/lesson-headers";

export default function LessonsHealthLoading(): React.ReactElement {
  return (
    <main className="a-page" aria-busy="true">
      <PageHeader
        crumbs={LESSON_HEALTH_HEADER.crumbs}
        title={LESSON_HEALTH_HEADER.title}
        description={LESSON_HEALTH_HEADER.description}
      />
      <KpiGridSkeleton labels={LESSON_HEALTH_KPI_LABELS} />
      <DataGridSkeleton columns={LESSON_HEALTH_COLUMNS} rows={8} />
    </main>
  );
}
