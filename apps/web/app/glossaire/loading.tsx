import React from "react";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";

export default function GlossaryLoading(): React.ReactElement {
  return (
    <div className="glossary-page__main" aria-busy="true" aria-label="Chargement du glossaire">
      <div aria-hidden="true">
        <div className="glossary-page__hero">
          <div>
            <Skeleton w={160} h={12} style={{ marginBottom: 18 }} />
            <Skeleton w="65%" h={64} style={{ marginBottom: 18 }} />
            <SkeletonText lines={2} lastWidth="70%" lineHeight={15} gap={10} />
          </div>
          <div className="glossary-page__count">
            <Skeleton w={80} h={56} style={{ marginBottom: 12 }} />
            <SkeletonText lines={2} lastWidth="75%" lineHeight={12} gap={8} />
          </div>
        </div>
        <div className="glossary-page__index" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {[90, 84, 80, 96, 120, 130].map((w) => (
            <Skeleton key={w} w={w} h={36} />
          ))}
        </div>
        {[0, 1, 2, 3].map((row) => (
          <div key={row} style={{ marginTop: 20 }}>
            <Skeleton w={180} h={22} style={{ marginBottom: 8 }} />
            <SkeletonText lines={2} lastWidth="85%" lineHeight={14} gap={6} />
          </div>
        ))}
      </div>
    </div>
  );
}
