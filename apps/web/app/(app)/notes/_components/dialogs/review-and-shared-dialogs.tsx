"use client";

import React, { useEffect, useRef, useState } from "react";
import { ModalShell } from "@cyberlearn/ui";
import { toast } from "sonner";
import type { NoteReportReasonKey } from "@cyberlearn/lib/notes/report-reasons";
import { RichNote } from "@/lib/markdown/render-rich-note";
import {
  answerNoteCardAction,
  loadDueNoteCardsAction,
  type DueNoteCard,
} from "../../_actions/card-actions";
import type { SerializedIncomingNote } from "../notes-shared";
import { ReportNoteForm } from "../report-note-form";
import { Btn } from "./dialog-shared";

export function CardsReviewDialog({
  open,
  scopeLabel,
  noteIds,
  onClose,
  onAnswered,
}: {
  open: boolean;
  scopeLabel: string;
  noteIds?: string[] | undefined;
  onClose: () => void;
  onAnswered: () => void;
}): React.JSX.Element {
  const [cards, setCards] = useState<DueNoteCard[] | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [tally, setTally] = useState({ knew: 0, again: 0 });
  const [sending, setSending] = useState(false);
  const revealRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setCards(null);
    setIndex(0);
    setRevealed(false);
    setTally({ knew: 0, again: 0 });
    let live = true;
    void loadDueNoteCardsAction({ noteIds }).then((rows) => {
      if (live) setCards(rows);
    });
    return () => {
      live = false;
    };
    // noteIds is read when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const card = cards?.[index];
  const done = cards !== null && index >= cards.length;

  const answer = (knew: boolean): void => {
    if (!card || sending) return;
    setSending(true);
    void answerNoteCardAction({ cardId: card.id, knew }).then((res) => {
      setSending(false);
      if (!res.ok) {
        toast.error("Réponse non enregistrée.");
        return;
      }
      setTally((t) => (knew ? { ...t, knew: t.knew + 1 } : { ...t, again: t.again + 1 }));
      setRevealed(false);
      setIndex((i) => i + 1);
      onAnswered();
      window.setTimeout(() => revealRef.current?.focus(), 0);
    });
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      eyebrow={`Cartes · ${scopeLabel}`}
      title="Réviser mes cartes"
      meta={cards && !done ? `${String(index + 1)} / ${String(cards.length)}` : undefined}
      maxWidth={680}
      className="notes-workspace nw-dialog nw-review"
    >
      <div className="nw-dialog__body">
        {cards === null ? <p className="nw-muted">Chargement…</p> : null}
        {cards?.length === 0 ? (
          <div className="nw-review__empty">
            <p>Aucune carte à revoir aujourd&apos;hui.</p>
            <p className="nw-muted">
              Écris une ligne <code>question :: réponse</code> dans une note, puis « Mettre à jour
              les cartes ». Elles reviennent après 1, 3, 7 puis 21 jours.
            </p>
          </div>
        ) : null}
        {card ? (
          <div className="nw-review__card">
            <div className="nw-review__progress" aria-hidden="true">
              <span
                style={{
                  width: `${String(Math.round((index / Math.max(1, cards.length)) * 100))}%`,
                }}
              />
            </div>
            <p className="nw-review__source">
              {card.noteTitle} · boîte {card.box}/4
            </p>
            <RichNote markdown={card.front} className="nw-review__front" />
            {revealed ? (
              <>
                <RichNote markdown={card.back} className="nw-review__back" />
                <div className="nw-review__actions">
                  <Btn
                    variant="ghost"
                    disabled={sending}
                    onClick={() => {
                      answer(false);
                    }}
                  >
                    À revoir
                  </Btn>
                  <Btn
                    variant="primary"
                    disabled={sending}
                    onClick={() => {
                      answer(true);
                    }}
                  >
                    Je savais
                  </Btn>
                </div>
              </>
            ) : (
              <div className="nw-review__actions">
                <Btn
                  variant="primary"
                  onClick={() => {
                    setRevealed(true);
                  }}
                  ref={revealRef}
                >
                  Afficher la réponse
                </Btn>
              </div>
            )}
          </div>
        ) : null}
        {done && cards.length > 0 ? (
          <div className="nw-review__empty">
            <p className="nw-review__score">
              {tally.knew} / {cards.length}
            </p>
            <p>
              Session terminée.{" "}
              {tally.again > 0
                ? `${String(tally.again)} carte${tally.again > 1 ? "s" : ""} reviendr${tally.again > 1 ? "ont" : "a"} demain.`
                : "Tout est su : les cartes montent d'une boîte."}
            </p>
            <Btn variant="primary" onClick={onClose}>
              Fermer
            </Btn>
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}

export function ReceivedNoteDialog({
  note,
  onClose,
  onDismiss,
  onReport,
}: {
  note: SerializedIncomingNote;
  onClose: () => void;
  onDismiss: () => Promise<boolean>;
  onReport: (input: {
    reason: NoteReportReasonKey;
    comment: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
}): React.JSX.Element {
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const date = new Date(note.sharedAt).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow={<span className="nw-accent">Partagée par {note.authorName}</span>}
      title={note.title}
      meta={`le ${date} · ${String(note.wordCount)} mot${note.wordCount > 1 ? "s" : ""}${note.lessonTitle ? ` · ${note.lessonTitle}` : ""}`}
      maxWidth={860}
      className="notes-workspace nw-dialog"
      actions={
        reporting ? undefined : (
          <>
            <Btn
              variant="quiet"
              onClick={() => {
                setReporting(true);
              }}
            >
              Signaler
            </Btn>
            <Btn
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void onDismiss().then((ok) => {
                  setBusy(false);
                  if (ok) onClose();
                  else toast.error("Impossible de retirer cette note.");
                });
              }}
            >
              Retirer de mes notes reçues
            </Btn>
          </>
        )
      }
    >
      <div className="nw-dialog__body">
        {reporting ? (
          <ReportNoteForm
            onSubmit={async (input) => {
              const res = await onReport(input);
              if (res.ok) onClose();
              return res;
            }}
            onCancel={() => {
              setReporting(false);
            }}
          />
        ) : (
          <RichNote markdown={note.content} />
        )}
      </div>
    </ModalShell>
  );
}
