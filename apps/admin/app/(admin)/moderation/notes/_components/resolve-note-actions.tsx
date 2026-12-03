"use client";

import React, { useTransition } from "react";
import { toast } from "sonner";
import { useAdminConfirmation } from "../../../_components/admin-confirmation";
import { resolveNoteReportsAction } from "../actions";

export function ResolveNoteActions({
  noteId,
  noteTitle,
  shareCount,
}: {
  noteId: string;
  noteTitle: string;
  shareCount: number;
}): React.ReactElement {
  const [pending, start] = useTransition();
  const confirm = useAdminConfirmation();

  const submit = (outcome: "UNSHARED" | "DISMISSED"): void => {
    void (async () => {
      if (outcome === "UNSHARED") {
        const ok = await confirm(
          `Retirer la note « ${noteTitle} » de tous ses partages (${String(shareCount)} personne${shareCount > 1 ? "s" : ""}) ? Son auteur conservera sa copie privée.`,
        );
        if (!ok) return;
      }
      start(async () => {
        const fd = new FormData();
        fd.set("noteId", noteId);
        fd.set("outcome", outcome);
        try {
          await resolveNoteReportsAction(fd);
          toast.success(
            outcome === "UNSHARED"
              ? "Note retirée de tous les partages."
              : "Signalements classés sans suite.",
          );
        } catch {
          toast.error("Impossible de traiter ces signalements.");
        }
      });
    })();
  };

  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          submit("UNSHARED");
        }}
        className="a-btn a-btn--danger a-btn--sm"
      >
        {pending ? "…" : "Retirer de tous les partages"}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          submit("DISMISSED");
        }}
        className="a-btn a-btn--ghost a-btn--sm"
      >
        {pending ? "…" : "Classer sans suite"}
      </button>
    </div>
  );
}
