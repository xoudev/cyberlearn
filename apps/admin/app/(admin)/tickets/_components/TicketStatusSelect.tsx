"use client";

import React, { useTransition } from "react";
import type { TicketStatus } from "@cyberlearn/db";
import { Select } from "@cyberlearn/ui";
import { notifyResult } from "@/lib/notify";
import { useAdminConfirmation } from "../../_components/admin-confirmation";
import { updateTicketStatusAction } from "../../_actions/ticket-actions";
import { isTicketStatus, TICKET_STATUSES } from "../ticket-meta";

const STATUS_COLORS: Record<TicketStatus, string> = {
  OPEN: "var(--a-danger)",
  IN_PROGRESS: "var(--a-warning)",
  RESOLVED: "var(--a-success)",
  CLOSED: "var(--a-faint)",
};

const STATUS_LABELS: Record<TicketStatus, string> = {
  OPEN: "Ouvert",
  IN_PROGRESS: "En cours",
  RESOLVED: "Résolu",
  CLOSED: "Fermé",
};

interface TicketStatusSelectProps {
  ticketId: string;
  currentStatus: TicketStatus;
  ticketLabel?: string;
}

/**
 * The status, stated and changed by the same control. What the server answers
 * is said in a toast: the new status, or its refusal, the control then staying
 * on the status the ticket still has.
 */
export function TicketStatusSelect({
  ticketId,
  currentStatus,
  ticketLabel,
}: TicketStatusSelectProps): React.ReactElement {
  const [isPending, startTransition] = useTransition();
  const confirm = useAdminConfirmation();

  return (
    <Select
      block={false}
      triggerStyle={{ fontWeight: 700, minWidth: 150 }}
      value={currentStatus}
      disabled={isPending}
      aria-label={
        ticketLabel !== undefined ? `Statut du ticket « ${ticketLabel} »` : "Statut du ticket"
      }
      options={TICKET_STATUSES.map((s) => ({
        value: s,
        label: STATUS_LABELS[s],
        tone: STATUS_COLORS[s],
      }))}
      onChange={(next) => {
        // Guard rather than cast: the options are ours, but the value comes
        // back out of the control as a plain string.
        if (!isTicketStatus(next) || next === currentStatus) return;
        void (async () => {
          if (next === "RESOLVED" || next === "CLOSED") {
            const ok = await confirm(
              `Passer ce ticket au statut « ${STATUS_LABELS[next]} » ? Un ticket résolu ou fermé n'accepte plus de nouveau message.`,
            );
            if (!ok) return;
          }
          startTransition(async () => {
            const result = await updateTicketStatusAction(ticketId, next);
            notifyResult(result, {
              success: `Ticket passé au statut « ${STATUS_LABELS[next]} ».`,
              error: "Le statut n'a pas pu être changé.",
            });
          });
        })();
      }}
    />
  );
}
