"use client";

import React, { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@cyberlearn/db/supabase/client";
import type { NotificationItem, NotificationType } from "@cyberlearn/db";
import { BadgeMedallion, toBadgeRarity, type BadgeRarity } from "@cyberlearn/ui";
import { notificationAge } from "@cyberlearn/lib/social/notification-age";
import {
  friendRequestSender,
  REQUEST_ANSWERED_LABEL,
  REQUEST_GONE_LABEL,
} from "@cyberlearn/lib/social/friendship";
import { FriendsGlyph } from "@/components/friend-mark";
import { PanelButton, useClickOutside } from "@/components/panel-trigger";
import {
  announceRead,
  markItemsRead,
  onReadElsewhere,
  unreadAfter,
} from "@/lib/notifications/read-sync";
import {
  getNotificationsAction,
  markNotificationReadAction,
  markAllNotificationsReadAction,
} from "@/app/(app)/_actions/notification-actions";
import {
  acceptFriendRequestAction,
  declineFriendRequestAction,
  type FriendActionResult,
} from "@/app/(app)/_actions/friend-actions";

// Keyed on the enum rather than on string: a new NotificationType now fails to
// compile until it has a glyph, instead of reaching the panel with a blank
// where the mark goes. Every glyph is a crisp 16x16 monochrome SVG matching the
// square Bastion aesthetic rather than OS-dependent colour emojis.
const TYPE_GLYPH_PATH: Record<NotificationType, string> = {
  LEVEL_UP: "M8 2.5v11M4 6.5 8 2.5l4 4",
  BADGE_EARNED: "M4 2.5h8v5.5L8 10.5 4 8V2.5ZM6 10.5v3l2-1 2 1v-3",
  PATH_COMPLETED: "M3 8.5 6.5 12 13 4.5",
  CERTIFICATE_ISSUED: "M3 3h10v10H3V3Zm2.5 3h5m-5 2.5h5m-5 2.5h3",
  REVIEW_REMINDER: "M8 4v4l2.5 1.5M3 8a5 5 0 1 0 10 0 5 5 0 0 0-10 0Z",
  ANNOUNCEMENT: "M3 6.5h3l5-3v9l-5-3H3v-3Zm2 3v3.5",
  TICKET_UPDATE: "M2.5 4.5h11v7h-11v-7Zm0 1.5 5.5 3.5 5.5-3.5",
  CLASS_ENROLLED: "M2 6.5 8 3.5l6 3-6 3-6-3Zm2 1.5v3.5l4 2 4-2V8",
  LESSON_ASSIGNED: "M4 2.5h8v11H4v-11Zm2 3h4m-4 2.5h4m-4 2.5h2.5",
  PATH_ASSIGNED: "M3 4h4v3H3V4Zm6 5h4v3H9V9ZM7 5.5h2v5",
  NOTE_SHARED: "M3 3h10v10H3V3Zm3 3.5h4m-4 3h4",
  MODERATION_ALERT: "M8 2.5 13 4.5v4c0 3-2.2 4.8-5 5.5-2.8-.7-5-2.5-5-5.5v-4l5-2Z",
  FORUM_REPLY: "M2.5 3.5h11v7.5H7l-3.5 2.5V11H2.5V3.5Z",
  // Drawn with FriendGlyph below.
  FRIEND_REQUEST: "",
  FRIEND_ACCEPTED: "",
  DUEL_INVITE: "M3 13 13 3m-4 0h4v4M3 3l4 4m2 2 4 4",
  DUEL_RESULT: "M3.5 2.5v11m0-10h8l-1.5 3 1.5 3h-8",
  TOURNAMENT_ANNOUNCED: "M4 3h8v3.5a4 4 0 0 1-8 0V3Zm4 7.5V13m-2.5 0h5",
  CERTIFICATE_REVOKED: "M3 3h10v10H3V3Zm2.5 2.5 5 5m0-5-5 5",
};

function NotificationGlyph({ type }: { type: NotificationType }): React.JSX.Element {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      data-notif-icon={type}
    >
      <path d={TYPE_GLYPH_PATH[type]} />
    </svg>
  );
}

/** The two types that get a drawn mark instead of a character. */
const FRIEND_TYPES = new Set<NotificationType>(["FRIEND_REQUEST", "FRIEND_ACCEPTED"]);

/**
 * The friends mark (components/friend-mark.tsx).
 *
 * An emoji would have done, and the rest of this list uses them - but the two
 * friend types are the ones that arrive in a burst (a request, then the answer,
 * then the next person), and a drawn mark in the accent colour is what lets
 * somebody scanning the panel see at a glance which lines are about people.
 *
 * Accepted gets a filled second head, pending an outlined one: the same mark
 * saying which of the two it is, without a second glyph to learn.
 */
function FriendGlyph({ accepted }: { accepted: boolean }): React.JSX.Element {
  return <FriendsGlyph color="var(--cosmetic-accent)" strokeWidth={1.4} filled={accepted} />;
}

// BADGE_EARNED notifications carry the badge rarity in their metadata JSON.
function badgeRarityFromMeta(item: NotificationItem): BadgeRarity {
  // SAFETY: notification metadata is untyped JSON; narrow before reading rarity.
  const meta = (item as { metadata?: unknown }).metadata;
  if (meta !== null && typeof meta === "object" && "rarity" in meta) {
    const r = meta.rarity;
    if (typeof r === "string") return toBadgeRarity(r);
  }
  return "COMMON";
}

const LOAD_FAILED = "Chargement impossible pour l'instant. Referme et rouvre pour réessayer.";
const MARK_ALL_FAILED =
  "Impossible de tout marquer comme lu pour l'instant. Réessaie dans un moment.";

interface NotificationPanelProps {
  initialUnreadCount: number;
  userId: string;
}

export function NotificationPanel({
  initialUnreadCount,
  userId,
}: NotificationPanelProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(initialUnreadCount);
  const [items, setItems] = useState<NotificationItem[]>([]);
  // The senders whose request still waits on the reader: the friend requests
  // whose notification can still be answered in place. Read with the list
  // (getNotificationsAction checks each one against the table).
  const [waiting, setWaiting] = useState<ReadonlySet<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  // What went wrong, said in the panel. An error thrown inside a transition
  // goes to the nearest error boundary, which for the navbar is the site's
  // own: a passing failure used to replace the whole page with it.
  const [failure, setFailure] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // The rows as last drawn, for news from the history page to be weighed against.
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useClickOutside(open, panelRef, buttonRef, setOpen);

  // What the history page (/notifications) marks read, the badge and the rows
  // follow: the navbar is not reloaded by a move between pages, and the count
  // it was given would otherwise stay as it was.
  useEffect(
    () =>
      onReadElsewhere("panel", (news) => {
        setUnread((count) => unreadAfter(count, itemsRef.current, news));
        setItems((prev) => markItemsRead(prev, news, new Date()));
      }),
    [],
  );

  // A row is a link now, so following it is the router's job: a click moves
  // to the page without reloading the site, and one that points at the
  // settings (a moderation decision points at the record) is caught by the
  // drawer like every other link to them. All that is left here is to get
  // the panel out of the way.
  const close = useCallback((): void => {
    setOpen(false);
  }, []);

  // Load notifications when panel opens
  useEffect(() => {
    if (!open || loaded) return;
    startTransition(async () => {
      setFailure(null);
      try {
        const res = await getNotificationsAction();
        if (res.success && res.notifications) {
          setItems(res.notifications);
          setWaiting(new Set(res.waitingSenders ?? []));
          setUnread(res.unreadCount ?? 0);
          setLoaded(true);
          return;
        }
      } catch {
        // Said below, like a refusal. Reopening the panel tries again.
      }
      setFailure(LOAD_FAILED);
    });
  }, [open, loaded]);

  // Whether the panel is open, for the subscription below to read without
  // being torn down and joined again at every opening and closing.
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  // Supabase Realtime - increment badge on new notifications
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    // Read through a function: the cleanup's write happens between the awaits.
    const run = { cancelled: false };
    const cancelled = (): boolean => run.cancelled;
    void (async () => {
      // The socket must carry the session's token before the channel joins:
      // the browser client reads its session from the cookie later, and a
      // channel joined with the anon key is let through the notifications
      // policy as nobody, so it never received a row.
      const { data } = await supabase.auth.getSession();
      if (cancelled()) return;
      await supabase.realtime.setAuth(data.session?.access_token ?? null);
      if (cancelled()) return;
      // A topic of its own per subscription: realtime-js hands back the
      // channel already open under a topic, and the one an earlier cleanup is
      // closing (React runs this effect twice in development) never delivers.
      channel = supabase
        .channel(`notifications:${userId}:${crypto.randomUUID()}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: `userId=eq.${userId}`,
          },
          (payload) => {
            setUnread((c) => c + 1);
            // If panel is open, prepend the new item
            if (openRef.current) {
              const incoming = payload.new as NotificationItem;
              setItems((prev) => [incoming, ...prev]);
              // A request that has just arrived is waiting by definition.
              const sender = friendRequestSender(incoming);
              if (sender !== null) setWaiting((prev) => new Set([...prev, sender]));
            } else {
              // Force reload next time panel opens
              setLoaded(false);
            }
          },
        )
        .subscribe();
    })();

    return () => {
      run.cancelled = true;
      if (channel !== null) void supabase.removeChannel(channel);
    };
  }, [userId]);

  const handleMarkRead = useCallback((id: string) => {
    startTransition(async () => {
      try {
        const res = await markNotificationReadAction(id);
        if (!res.success) return;
      } catch {
        // The notice stays unread, which is the truth; the next opening reads
        // it again. Following its link still works.
        return;
      }
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date() } : n)));
      setUnread((c) => Math.max(0, c - 1));
      announceRead({ source: "panel", ids: [id] });
    });
  }, []);

  const handleMarkAllRead = useCallback(() => {
    startTransition(async () => {
      setFailure(null);
      try {
        const res = await markAllNotificationsReadAction();
        if (!res.success) throw new Error("refused");
      } catch {
        setFailure(MARK_ALL_FAILED);
        return;
      }
      setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date() })));
      setUnread(0);
      announceRead({ source: "panel", all: true });
    });
  }, []);

  const handleBellClick = useCallback(() => {
    setOpen((o) => !o);
  }, []);

  const hasUnread = unread > 0;

  return (
    <div style={{ position: "relative" }}>
      <PanelButton
        buttonRef={buttonRef}
        open={open}
        count={unread}
        label={hasUnread ? `${String(unread)} notifications non lues` : "Notifications"}
        onClick={handleBellClick}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      </PanelButton>

      {/* Panel */}
      {open && (
        <div className="card notif-panel chrome-notifications" ref={panelRef}>
          {/* Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "14px 18px",
              borderBottom: "1px solid #303137",
              position: "sticky",
              top: 0,
              background: "#121418",
              zIndex: 1,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                className="mono-label chrome-panel-title"
                style={{
                  color: "#f4f2ed",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span
                  style={{
                    width: 12,
                    height: 1,
                    background: "var(--cosmetic-accent)",
                    display: "inline-block",
                  }}
                />
                Notifications
              </span>
              {hasUnread && (
                <span
                  style={{
                    fontFamily: "var(--font-interface)",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "#0b0c0e",
                    background: "var(--cosmetic-accent)",
                    padding: "2px 6px",
                  }}
                >
                  {String(unread)} non lue{unread > 1 ? "s" : ""}
                </span>
              )}
            </div>
            {hasUnread && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={isPending}
                className="link-action mono-label"
                style={{
                  minHeight: 44,
                  color: "var(--cosmetic-accent-hover)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                Tout lire
              </button>
            )}
          </div>

          {failure !== null && (
            <p
              role="alert"
              style={{
                margin: 0,
                padding: "12px 18px",
                fontFamily: "var(--font-interface)",
                fontSize: 13,
                lineHeight: 1.5,
                color: "var(--color-state-danger)",
                borderBottom: "1px solid #303137",
              }}
            >
              {failure}
            </p>
          )}

          {/* List */}
          {isPending && !loaded ? (
            <div
              style={{
                padding: "32px 18px",
                textAlign: "center",
                fontFamily: "var(--font-interface)",
                fontSize: 13,
                color: "#aaa79f",
              }}
            >
              Chargement…
            </div>
          ) : !loaded && failure === LOAD_FAILED ? null : items.length === 0 ? (
            <div style={{ padding: "40px 18px", textAlign: "center" }}>
              <svg
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#74767d"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ marginBottom: 10, margin: "0 auto 10px" }}
              >
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <p
                className="chrome-panel-empty"
                style={{
                  fontFamily: "var(--font-interface)",
                  fontSize: 13,
                  color: "#aaa79f",
                  margin: 0,
                }}
              >
                Aucune notification
              </p>
            </div>
          ) : (
            <div>
              {items.map((item) => (
                <NotificationRow
                  key={item.id}
                  item={item}
                  waiting={waiting}
                  onRead={handleMarkRead}
                  onFollow={close}
                />
              ))}
            </div>
          )}

          {/* The panel shows the last twenty: the rest are on the history. */}
          <div
            style={{
              position: "sticky",
              bottom: 0,
              padding: "4px 18px",
              borderTop: "1px solid #303137",
              background: "#121418",
              textAlign: "center",
            }}
          >
            <Link
              href="/notifications"
              onClick={close}
              className="link-action mono-label"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                color: "var(--cosmetic-accent-hover)",
              }}
            >
              Tout voir
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * "Accepter" and "Refuser" under a friend request's notice, beside its link
 * rather than inside it: a control inside a link is two controls in one.
 * Refusing removes only a request still waiting (declineFriendRequestAction),
 * never a friendship accepted elsewhere since the notice arrived. Once
 * answered, the notice says how, and is read.
 */
function FriendRequestAnswer({
  senderId,
  onAnswered,
}: {
  senderId: string;
  onAnswered: () => void;
}): React.JSX.Element {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const answer = (accept: boolean): void => {
    setError(null);
    start(async () => {
      let result: FriendActionResult;
      try {
        result = accept
          ? await acceptFriendRequestAction(senderId)
          : await declineFriendRequestAction(senderId);
      } catch {
        setError("Impossible pour l'instant. Réessaie dans un moment.");
        return;
      }
      if (result.ok) {
        setSaid(REQUEST_ANSWERED_LABEL[accept ? "accepted" : "declined"]);
        onAnswered();
      } else if (result.error === undefined || result.error === REQUEST_GONE_LABEL) {
        // Answered from the friends panel or the profile, or taken back:
        // nothing left to answer, so the buttons go.
        setSaid(REQUEST_GONE_LABEL);
        onAnswered();
      } else {
        setError(result.error);
      }
    });
  };

  if (said !== null) {
    return (
      <p className="notif-answer notif-answer--said" role="status">
        {said}
      </p>
    );
  }
  return (
    <div className="notif-answer" role="group" aria-label="Répondre à la demande d'ami">
      <button
        type="button"
        className="btn btn--accent btn--sm"
        disabled={pending}
        onClick={() => {
          answer(true);
        }}
      >
        Accepter
      </button>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        disabled={pending}
        onClick={() => {
          answer(false);
        }}
      >
        Refuser
      </button>
      {error !== null && (
        <span className="notif-answer-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** Where every notice is read in full. */
const NOTIFICATIONS_PAGE = "/notifications";

/** The bell's text: two lines at most. */
const CLAMPED_BODY: React.CSSProperties = {
  display: "-webkit-box",
  WebkitLineClamp: 2,
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- -webkit-line-clamp only clamps inside a vertical -webkit-box; the standard line-clamp has no support yet
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
};

/** The history page's text: all of it, its paragraphs kept, a long address wrapped. */
const FULL_BODY: React.CSSProperties = {
  display: "block",
  whiteSpace: "pre-line",
  overflowWrap: "anywhere",
};

/** Whether a notice's link is one of the site's route handlers, not a page. */
function isRouteHandler(href: string): boolean {
  return href === "/api" || href.startsWith("/api/");
}

/**
 * One notice. A notice that leads somewhere is a link, one that only needs
 * reading is a button that marks it read, and a read one with nowhere to go
 * is plain text: a row is a control only when there is something to do.
 *
 * It used to be a clickable <div>: no role, out of the tab order, deaf to
 * Enter, and following it reloaded the whole site.
 *
 * Exported for the history page (/notifications), which lists the same rows
 * with their text in full (`full`). The bell cuts a text at two lines, so an
 * announcement with no link of its own leads there, where it can be read: a
 * message from the console runs to a few paragraphs.
 */
export function NotificationRow({
  item,
  waiting,
  onRead,
  onFollow,
  full = false,
}: {
  item: NotificationItem;
  /** The senders whose request still waits on the reader. */
  waiting: ReadonlySet<string>;
  onRead: (id: string) => void;
  onFollow: () => void;
  /** The whole text, its line breaks kept: the history page. */
  full?: boolean;
}): React.JSX.Element {
  // A friend request still waiting is answered from the notice itself: its
  // row and the two buttons under it, side by side in one item.
  const sender = friendRequestSender(item);
  const row = <NoticeRow item={item} onRead={onRead} onFollow={onFollow} full={full} />;
  if (sender === null || !waiting.has(sender)) return row;
  return (
    <div className="notif-item">
      {row}
      <FriendRequestAnswer
        senderId={sender}
        onAnswered={() => {
          if (!item.readAt) onRead(item.id);
        }}
      />
    </div>
  );
}

/** The notice itself: a link, a button, or text, as described above. */
function NoticeRow({
  item,
  onRead,
  onFollow,
  full,
}: {
  item: NotificationItem;
  onRead: (id: string) => void;
  onFollow: () => void;
  full: boolean;
}): React.JSX.Element {
  const isUnread = !item.readAt;
  const href =
    item.actionUrl ?? (!full && item.type === "ANNOUNCEMENT" ? NOTIFICATIONS_PAGE : null);
  // The unit follows the gap, as in the app: it used to be minutes whatever
  // the gap, so last week read "il y a 10 080 minutes". A row pushed by
  // Realtime carries the date as a string, which the helper reads too.
  const dateStr = notificationAge(item.createdAt, Date.now());
  const style: React.CSSProperties = {
    background: "transparent",
  };

  const content = (
    <>
      {/* Icon */}
      {item.type === "BADGE_EARNED" ? (
        <BadgeMedallion rarity={badgeRarityFromMeta(item)} size="xs" style={{ flexShrink: 0 }} />
      ) : FRIEND_TYPES.has(item.type) ? (
        <span
          style={{
            width: 32,
            height: 32,
            background: "#191c22",
            border: `1px solid ${isUnread ? "var(--cosmetic-accent)" : "#303137"}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <FriendGlyph accepted={item.type === "FRIEND_ACCEPTED"} />
        </span>
      ) : (
        <span
          aria-hidden="true"
          style={{
            width: 32,
            height: 32,
            background: "#191c22",
            border: `1px solid ${isUnread ? "var(--cosmetic-accent)" : "#303137"}`,
            color:
              item.type === "CERTIFICATE_REVOKED" || item.type === "MODERATION_ALERT"
                ? "var(--color-state-danger)"
                : isUnread
                  ? "var(--cosmetic-accent)"
                  : "#c2bfb8",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <NotificationGlyph type={item.type} />
        </span>
      )}

      {/* Content: spans, so the row stays valid inside a button. */}
      <span style={{ display: "block", flex: 1, minWidth: 0 }}>
        <span
          style={{
            display: "block",
            fontFamily: "var(--font-interface)",
            fontSize: 14,
            fontWeight: isUnread ? 600 : 400,
            color: isUnread ? "#f4f2ed" : "#c2bfb8",
            marginBottom: 3,
            lineHeight: 1.4,
          }}
        >
          {item.title}
        </span>
        <span
          style={{
            fontFamily: "var(--font-interface)",
            fontSize: 13,
            color: "#aaa79f",
            lineHeight: 1.5,
            marginBottom: 4,
            ...(full ? FULL_BODY : CLAMPED_BODY),
          }}
        >
          {item.body}
        </span>
        <span
          style={{
            display: "block",
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            color: "#aaa79f",
          }}
        >
          {dateStr}
        </span>
      </span>

      {/* Unread dot */}
      {isUnread && (
        <span
          aria-hidden="true"
          style={{
            width: 8,
            height: 8,
            background: "var(--cosmetic-accent)",
            marginTop: 6,
            flexShrink: 0,
          }}
        />
      )}
    </>
  );

  if (href !== null) {
    const follow = (event: React.MouseEvent<HTMLAnchorElement>): void => {
      if (isUnread) onRead(item.id);
      // A new tab leaves this one where it was, panel included.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      onFollow();
    };
    // A route handler is not a page the router can open: it would fetch it as
    // one, fail, and fall back to loading it anyway. A plain link loads it
    // once. Certificate notices used to point at the PDF route; the stored
    // ones were rewritten (migration 20261011120000_certificate_notice_links),
    // and this keeps any other route handler off the router.
    if (isRouteHandler(href)) {
      return (
        <a href={href} className="notif-row" style={style} onClick={follow}>
          {content}
        </a>
      );
    }
    return (
      <Link
        href={href}
        // Twenty rows open at once: fetching every page they point at, on
        // the chance one is clicked, is twenty requests for one click.
        prefetch={false}
        className="notif-row"
        style={style}
        onClick={follow}
      >
        {content}
      </Link>
    );
  }

  if (isUnread) {
    return (
      <button
        type="button"
        className="notif-row"
        style={style}
        onClick={() => {
          onRead(item.id);
        }}
      >
        {content}
      </button>
    );
  }

  return (
    <div className="notif-row" style={style}>
      {content}
    </div>
  );
}
