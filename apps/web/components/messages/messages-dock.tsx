"use client";

// "use client" justified: a floating panel that opens and closes, follows new
// messages live (Supabase Realtime) and keeps the conversation being read in
// state while the page underneath stays where it is.

import React, { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createSupabaseBrowserClient } from "@cyberlearn/db/supabase/client";
import type { ConversationView as ConversationSummary } from "@/lib/messages/messages";
import { conversationWithAction, getInboxAction } from "@/app/(app)/_actions/message-actions";
import { OPEN_MESSAGES_EVENT, type OpenMessagesDetail } from "./open-messages";
import { ConversationRow } from "./conversation-row";
import { Conversation } from "./conversation-thread";
import { ChatIcon, CloseIcon, LOAD_FAILED, ordered, PenIcon, type View } from "./messages-shared";
import { NewMessage } from "./new-message-view";
import "./messages-dock.css";

/**
 * The messages button, at the bottom right of every signed-in page, and the
 * panel it opens: the conversations (and the requests waiting for an answer),
 * one conversation at a time, and a new message to a friend or a @pseudo.
 */
export function MessagesDock({ userId }: { userId: string }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ kind: "list" });
  const [tab, setTab] = useState<"discussions" | "requests">("discussions");
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [inboxLoaded, setInboxLoaded] = useState(false);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [unread, setUnread] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const viewRef = useRef<View>(view);
  viewRef.current = view;
  const [threadVersion, setThreadVersion] = useState(0);
  const fabRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const wasOpenRef = useRef(false);

  const loadInbox = useCallback(() => {
    setInboxLoading(true);
    startTransition(async () => {
      try {
        const res = await getInboxAction();
        setConversations(res.conversations);
        setUnread(res.unread);
        setFailure(null);
      } catch {
        setFailure(LOAD_FAILED);
      } finally {
        setInboxLoaded(true);
        setInboxLoading(false);
      }
    });
  }, []);

  // The count on the button, once the page is up.
  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  // New messages, live. The policy on direct_messages lets a subscriber see
  // the rows of its own conversations only.
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    // Read through a function: the cleanup's write happens between the awaits.
    const run = { cancelled: false };
    const cancelled = (): boolean => run.cancelled;
    void (async () => {
      // The socket must carry the session's token before the channel joins:
      // the browser client reads its session from the cookie later, and a
      // channel joined with the anon key is let through the policy as nobody,
      // so it never receives a row.
      const { data } = await supabase.auth.getSession();
      if (cancelled()) return;
      await supabase.realtime.setAuth(data.session?.access_token ?? null);
      if (cancelled()) return;
      // A name of its own per subscription: realtime-js hands back the channel
      // already open under a name, and the one an earlier cleanup is closing
      // (React runs this effect twice in development) would never deliver.
      channel = supabase
        .channel(`direct-messages:${userId}:${crypto.randomUUID()}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "direct_messages" },
          (payload) => {
            // Realtime types the row loosely; only its conversation is read.
            const row = payload.new as { conversationId?: string };
            const current = viewRef.current;
            if (current.kind === "thread" && current.conversationId === row.conversationId) {
              setThreadVersion((v) => v + 1);
            }
            loadInbox();
          },
        )
        .subscribe();
    })();
    return () => {
      run.cancelled = true;
      if (channel !== null) void supabase.removeChannel(channel);
    };
  }, [userId, loadInbox]);

  // A page asks for a conversation with somebody: theirs if it exists, a draft otherwise.
  useEffect(() => {
    const onOpen = (event: Event): void => {
      const detail = (event as CustomEvent<OpenMessagesDetail>).detail; // dispatched by openMessagesWith, typed there
      setOpen(true);
      startTransition(async () => {
        const res = await conversationWithAction(detail.userId);
        if (res.ok && res.conversationId !== null) {
          setView({ kind: "thread", conversationId: res.conversationId });
        } else {
          setView({
            kind: "draft",
            person: {
              id: detail.userId,
              displayName: detail.displayName,
              username: detail.username,
            },
          });
        }
      });
    };
    window.addEventListener(OPEN_MESSAGES_EVENT, onOpen);
    return () => {
      window.removeEventListener(OPEN_MESSAGES_EVENT, onOpen);
    };
  }, []);

  // Escape closes the panel, and focus moves cleanly between FAB and panel.
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const firstFocusable = panelRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      firstFocusable?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      fabRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = (): void => {
    const next = !open;
    setOpen(next);
    if (next) loadInbox();
  };

  const requests = conversations.filter((c) => c.incomingRequest);
  const discussions = ordered(conversations.filter((c) => !c.incomingRequest));
  const requestCount = requests.length;

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextTab = tab === "discussions" ? "requests" : "discussions";
    setTab(nextTab);
    const targetId = nextTab === "discussions" ? "msg-tab-discussions" : "msg-tab-requests";
    document.getElementById(targetId)?.focus();
  };

  return (
    <div className={open ? "msg-panel-open" : undefined}>
      {open && (
        <section ref={panelRef} className="msg-panel" aria-label="Messages">
          {view.kind === "list" && (
            <>
              <header className="msg-head">
                <div className="msg-head-title">
                  <h2 className="msg-title" style={{ margin: 0 }}>
                    Messages
                  </h2>
                </div>
                <button
                  type="button"
                  className="msg-icon-btn"
                  aria-label="Nouveau message"
                  onClick={() => {
                    setView({ kind: "new" });
                  }}
                >
                  <PenIcon />
                </button>
                <button
                  type="button"
                  className="msg-icon-btn"
                  aria-label="Fermer les messages"
                  onClick={() => {
                    setOpen(false);
                  }}
                >
                  <CloseIcon />
                </button>
              </header>
              <div
                className="msg-tabs"
                role="tablist"
                aria-label="Messages"
                onKeyDown={onTabKeyDown}
              >
                <button
                  id="msg-tab-discussions"
                  type="button"
                  role="tab"
                  aria-selected={tab === "discussions"}
                  aria-controls="msg-tabpanel"
                  tabIndex={tab === "discussions" ? 0 : -1}
                  className="msg-tab"
                  onClick={() => {
                    setTab("discussions");
                  }}
                >
                  Discussions
                </button>
                <button
                  id="msg-tab-requests"
                  type="button"
                  role="tab"
                  aria-selected={tab === "requests"}
                  aria-controls="msg-tabpanel"
                  tabIndex={tab === "requests" ? 0 : -1}
                  className="msg-tab"
                  onClick={() => {
                    setTab("requests");
                  }}
                >
                  Demandes
                  {requestCount > 0 && <span className="msg-tab-count">{requestCount}</span>}
                </button>
              </div>
              <div
                id="msg-tabpanel"
                className="msg-scroll"
                role="tabpanel"
                aria-labelledby={tab === "discussions" ? "msg-tab-discussions" : "msg-tab-requests"}
              >
                {failure !== null && (
                  <p className="msg-error" role="alert" style={{ paddingTop: 12 }}>
                    {failure}
                  </p>
                )}
                {!inboxLoaded && inboxLoading && (
                  <p className="msg-empty" role="status">
                    Chargement des discussions…
                  </p>
                )}
                {(tab === "discussions" ? discussions : requests).map((c) => (
                  <ConversationRow
                    key={c.id}
                    conversation={c}
                    onOpen={() => {
                      setView({ kind: "thread", conversationId: c.id });
                    }}
                  />
                ))}
                {inboxLoaded &&
                  tab === "discussions" &&
                  discussions.length === 0 &&
                  failure === null && (
                    <p className="msg-empty">
                      Aucune discussion pour l&apos;instant. Écris à un ami avec le crayon en haut
                      du panneau.
                    </p>
                  )}
                {inboxLoaded && tab === "requests" && requests.length === 0 && (
                  <p className="msg-empty">
                    Aucune demande. Quand un compte qui n&apos;est pas ton ami t&apos;écrit, son
                    message arrive ici : tu choisis de l&apos;accepter ou non.
                  </p>
                )}
              </div>
              {/* The settings drawer catches this link and opens on the section. */}
              <footer className="msg-foot">
                <a
                  href="/settings/privacy"
                  className="msg-link-btn"
                  onClick={() => {
                    setOpen(false);
                  }}
                >
                  Comptes bloqués et qui peut m&apos;écrire
                </a>
              </footer>
            </>
          )}

          {view.kind === "new" && (
            <NewMessage
              onBack={() => {
                setView({ kind: "list" });
              }}
              onPick={(person) => {
                startTransition(async () => {
                  const res = await conversationWithAction(person.id);
                  setView(
                    res.ok && res.conversationId !== null
                      ? { kind: "thread", conversationId: res.conversationId }
                      : { kind: "draft", person },
                  );
                });
              }}
            />
          )}

          {(view.kind === "thread" || view.kind === "draft") && (
            <Conversation
              key={view.kind === "thread" ? view.conversationId : `draft-${view.person.id}`}
              view={view}
              version={threadVersion}
              onBack={() => {
                setView({ kind: "list" });
                loadInbox();
              }}
              onStarted={(conversationId) => {
                setView({ kind: "thread", conversationId });
                loadInbox();
              }}
              onChanged={loadInbox}
            />
          )}
        </section>
      )}

      <button
        ref={fabRef}
        type="button"
        className="msg-fab"
        aria-expanded={open}
        aria-label={unread > 0 ? `Messages, ${String(unread)} non lus` : "Messages"}
        onClick={toggle}
      >
        <ChatIcon />
        {unread > 0 && <span className="msg-fab-count">{unread > 99 ? "99+" : unread}</span>}
      </button>
    </div>
  );
}
