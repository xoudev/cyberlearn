import React from "react";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { brandTypeface } from "@/components/brand-typeface";
import "../catalogue.css";

export default function PublicPathLoading(): React.ReactElement {
  return (
    <div
      className={`public-catalogue__main public-path learning-catalogue ${brandTypeface}`}
      aria-busy="true"
      aria-label="Chargement du parcours"
    >
      <div aria-hidden="true">
        <div className="public-path__crumb">
          <Skeleton w={180} h={14} />
        </div>
        <div className="catalogue-heading public-path__heading">
          <div>
            <Skeleton w={120} h={12} style={{ marginBottom: 18 }} />
            <Skeleton w="75%" h={64} style={{ marginBottom: 18 }} />
            <SkeletonText lines={3} lastWidth="60%" lineHeight={15} gap={10} />
            <div className="public-path__actions">
              <Skeleton w={200} h={46} />
              <Skeleton w={150} h={46} />
            </div>
          </div>
          <div className="catalogue-summary">
            <Skeleton w={110} h={48} style={{ marginBottom: 18 }} />
            <SkeletonText lines={4} lastWidth="80%" lineHeight={14} gap={12} />
          </div>
        </div>
        <div className="public-path__programme">
          <Skeleton w={220} h={32} style={{ marginBottom: 24 }} />
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} w="100%" h={56} style={{ marginBottom: 10 }} />
          ))}
        </div>
      </div>
    </div>
  );
}
