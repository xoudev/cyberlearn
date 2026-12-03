"use client";

import React, { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { MESSAGE_BODY_MAX } from "@cyberlearn/lib/messages/rules";
import { NOTE_REPORT_REASON_LABELS } from "@cyberlearn/lib/notes/report-reasons";
import type { ThreadMessage } from "@cyberlearn/db";
import type { ConversationView as ConversationSummary } from "@/lib/messages/messages";
import {
  answerRequestAction,
  blockConversationAction,
  getThreadAction,
  reportMessageAction,
  sendMessageAction,
} from "@/app/(app)/_actions/message-actions";
import {
  Avatar,
  BackIcon,
  dayLabel,
  DotsIcon,
  LOAD_FAILED,
  nameOf,
  personName,
  sameDay,
  SendIcon,
  type Person,
  type View,
} from "./messages-shared";

export function Conversation({
  view,
  version,
  onBack,
  onStarted,
  onChanged,
}: {
  view: Extract<View, { kind: "thread" } | { kind: "draft" }>;
  version: number;
  onBack: () => void;
  onStarted: (conversationId: string) => void;
  onChanged: () => void;
}): React.JSX.Element {
  const [summary, setSummary] = useState<ConversationSummary | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [threadLoaded, setThreadLoaded] = useState(view.kind === "draft");
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [confirmingBlock, setConfirmingBlock] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);
  const conversationId = view.kind === "thread" ? view.conversationId : null;

  const load = useCallback(
    (before?: string) => {
      if (conversationId === null) return;
      startTransition(async () => {
        try {
          const res = await getThreadAction({ conversationId, before });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          setSummary(res.conversation);
          setHasMore(res.hasMore);
          setMessages((prev) => (before === undefined ? res.messages : [...res.messages, ...prev]));
          setError(null);
          if (before === undefined) onChanged();
        } catch {
          setError(LOAD_FAILED);
        } finally {
          setThreadLoaded(true);
        }
      });
    },
    [conversationId, onChanged],
  );

  useEffect(() => {
    load();
  }, [load, version]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const team = summary?.kind === "TEAM";
  const person: Person | null = view.kind === "draft" ? view.person : (summary?.other ?? null);
  const title =
    view.kind === "draft" ? personName(view.person, "") : summary ? nameOf(summary) : "";

  const answer = (choice: "accept" | "decline"): void => {
    if (conversationId === null) return;
    startTransition(async () => {
      const res = await answerRequestAction({ conversationId, answer: choice });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onChanged();
      if (choice === "decline") onBack();
      else load();
    });
  };

  const requestBlock = (): void => {
    if (conversationId === null) return;
    setMenu(false);
    setConfirmingBlock(true);
  };

  const confirmBlock = (): void => {
    if (conversationId === null) return;
    startTransition(async () => {
      const res = await blockConversationAction({ conversationId });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setConfirmingBlock(false);
      onChanged();
      onBack();
    });
  };

  const send = (text: string, done: () => void): void => {
    startTransition(async () => {
      const res = await sendMessageAction(
        conversationId !== null
          ? { conversationId, body: text }
          : { recipientId: view.kind === "draft" ? view.person.id : "", body: text },
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(null);
      done();
      if (conversationId === null) {
        onStarted(res.conversationId);
        return;
      }
      setMessages((prev) => [...prev, res.message]);
      onChanged();
    });
  };

  const incoming = summary?.incomingRequest === true;
  const waiting = summary?.outgoingRequest === true;
  const handle = team ? "Compte officiel" : person?.username ? `@${person.username}` : "";

  return (
    <>
      <header className="msg-head" style={{ position: "relative" }}>
        <button
          type="button"
          className="msg-icon-btn"
          aria-label="Retour aux discussions"
          onClick={onBack}
        >
          <BackIcon />
        </button>
        <Avatar person={person} team={team} />
        <div className="msg-head-title">
          <div className="msg-row-name">{title}</div>
          <div className="msg-meta" style={{ textTransform: team ? "uppercase" : "none" }}>
            {handle}
          </div>
        </div>
        {!team && conversationId !== null && (
          <button
            type="button"
            className="msg-icon-btn"
            aria-label="Options de la discussion"
            aria-expanded={menu}
            onClick={() => {
              setMenu((m) => !m);
            }}
          >
            <DotsIcon />
          </button>
        )}
        {menu && (
          <div className="msg-menu" role="menu">
            <button type="button" role="menuitem" onClick={requestBlock}>
              Bloquer ce compte
            </button>
          </div>
        )}
      </header>

      <div className="msg-scroll">
        <div className="msg-thread">
          {!threadLoaded && view.kind === "thread" && (
            <p className="msg-empty" role="status">
              Chargement de la discussion…
            </p>
          )}
          {confirmingBlock && (
            <div className="msg-card" role="alertdialog" aria-label={`Bloquer ${title}`}>
              <div className="msg-card-title">Bloquer {title} ?</div>
              <div style={{ color: "var(--color-text-secondary)" }}>
                Vous ne pourrez plus vous écrire, ni l&apos;un ni l&apos;autre. Tu pourras le
                débloquer dans Paramètres, Confidentialité.
              </div>
              <div className="msg-actions">
                <button
                  type="button"
                  className="msg-btn msg-btn-danger"
                  disabled={pending}
                  onClick={confirmBlock}
                >
                  Confirmer le blocage
                </button>
                <button
                  type="button"
                  className="msg-btn"
                  disabled={pending}
                  onClick={() => {
                    setConfirmingBlock(false);
                  }}
                >
                  Annuler
                </button>
              </div>
            </div>
          )}
          {hasMore && (
            <button
              type="button"
              className="msg-link-btn"
              style={{ alignSelf: "center" }}
              onClick={() => {
                const first = messages[0];
                if (first) load(new Date(first.createdAt).toISOString());
              }}
            >
              Messages plus anciens
            </button>
          )}
          {view.kind === "draft" && (
            <p className="msg-empty" style={{ padding: "20px 4px" }}>
              Écris ton premier message à {title}.
            </p>
          )}
          {messages.map((m, i) => {
            const previous = messages[i - 1];
            const newDay =
              previous === undefined ||
              !sameDay(new Date(previous.createdAt), new Date(m.createdAt));
            return (
              <React.Fragment key={m.id}>
                {newDay && <span className="msg-meta msg-day">{dayLabel(m.createdAt)}</span>}
                <div
                  className={`msg-bubble-wrap ${m.mine ? "msg-bubble-wrap-mine" : "msg-bubble-wrap-theirs"}`}
                >
                  <div className={`msg-bubble ${m.mine ? "msg-bubble-mine" : "msg-bubble-theirs"}`}>
                    {m.body}
                  </div>
                  {!m.mine && !m.fromTeam && reporting !== m.id && (
                    <div className="msg-bubble-actions">
                      <button
                        type="button"
                        className="msg-link-btn"
                        onClick={() => {
                          setReporting(m.id);
                          setNotice(null);
                        }}
                      >
                        Signaler
                      </button>
                    </div>
                  )}
                  {reporting === m.id && (
                    <ReportForm
                      messageId={m.id}
                      onDone={(text) => {
                        setReporting(null);
                        setNotice(text);
                      }}
                    />
                  )}
                </div>
              </React.Fragment>
            );
          })}

          {incoming && (
            <div className="msg-card">
              <div className="msg-card-title">{title} veut t&apos;écrire</div>
              <div style={{ color: "var(--color-text-secondary)" }}>
                Tant que tu n&apos;as pas accepté, ce compte ne voit pas que tu as lu son message,
                et ne peut pas t&apos;en envoyer d&apos;autre.
              </div>
              <div className="msg-actions">
                <button
                  type="button"
                  className="msg-btn msg-btn-primary"
                  disabled={pending}
                  onClick={() => {
                    answer("accept");
                  }}
                >
                  Accepter
                </button>
                <button
                  type="button"
                  className="msg-btn"
                  disabled={pending}
                  onClick={() => {
                    answer("decline");
                  }}
                >
                  Refuser
                </button>
                <button
                  type="button"
                  className="msg-btn msg-btn-danger"
                  disabled={pending}
                  onClick={requestBlock}
                >
                  Bloquer
                </button>
              </div>
            </div>
          )}
          <div ref={bottom} />
        </div>
      </div>

      {notice !== null && <p className="msg-note">{notice}</p>}
      {error !== null && (
        <p className="msg-error" role="alert" style={{ paddingTop: 10 }}>
          {error}
        </p>
      )}

      {waiting ? (
        <p className="msg-note">
          Ta demande attend sa réponse. Tu pourras écrire de nouveau quand {title} l&apos;aura
          acceptée.
        </p>
      ) : incoming ? null : (
        <Composer
          placeholder={team ? "Répondre à l'équipe…" : "Écrire un message…"}
          disabled={pending}
          onSend={send}
        />
      )}
    </>
  );
}

function Composer({
  placeholder,
  disabled,
  onSend,
}: {
  placeholder: string;
  disabled: boolean;
  onSend: (text: string, done: () => void) => void;
}): React.JSX.Element {
  const [text, setText] = useState("");
  const trimmed = text.trim();
  const submit = (): void => {
    if (trimmed === "" || disabled) return;
    onSend(trimmed, () => {
      setText("");
    });
  };
  return (
    <form
      className="msg-compose"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        value={text}
        rows={1}
        maxLength={MESSAGE_BODY_MAX}
        placeholder={placeholder}
        aria-label="Message"
        onChange={(e) => {
          setText(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <button
        type="submit"
        className="msg-send"
        aria-label="Envoyer"
        disabled={disabled || trimmed === ""}
      >
        <SendIcon />
      </button>
    </form>
  );
}

// SAFETY: Object.entries widens keys to string; NOTE_REPORT_REASON_LABELS keys are report reasons.
const REASONS = Object.entries(NOTE_REPORT_REASON_LABELS) as [
  keyof typeof NOTE_REPORT_REASON_LABELS,
  string,
][];

function ReportForm({
  messageId,
  onDone,
}: {
  messageId: string;
  onDone: (notice: string | null) => void;
}): React.JSX.Element {
  const [reason, setReason] = useState<string>("HATE");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="msg-report msg-card"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await reportMessageAction({ messageId, reason, comment: comment.trim() });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          onDone(
            "Message signalé. L'équipe le lira, lui seul : le reste de la discussion reste privé.",
          );
        });
      }}
    >
      <label className="msg-card-title" htmlFor={`reason-${messageId}`}>
        Signaler ce message
      </label>
      <select
        id={`reason-${messageId}`}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value);
        }}
      >
        {REASONS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <textarea
        rows={2}
        maxLength={500}
        value={comment}
        placeholder="Un détail pour l'équipe (facultatif)"
        aria-label="Détail du signalement"
        onChange={(e) => {
          setComment(e.target.value);
        }}
      />
      {error !== null && (
        <p style={{ margin: 0, color: "var(--color-danger, #ff8a80)" }}>{error}</p>
      )}
      <div className="msg-actions" style={{ marginTop: 0 }}>
        <button type="submit" className="msg-btn msg-btn-primary" disabled={pending}>
          Signaler
        </button>
        <button
          type="button"
          className="msg-btn"
          onClick={() => {
            onDone(null);
          }}
        >
          Annuler
        </button>
      </div>
    </form>
  );
}
