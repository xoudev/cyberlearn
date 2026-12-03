import type { ContentReportSurface, Prisma } from "@prisma/client";
import { AUDIT_ACTION } from "../../audit-actions.js";
import type { ConsolePage } from "../console-page.js";

/**
 * What people publish to each other, as the console moderates it by hand: a
 * forum message, a question or an answer under a lesson, a challenge solution,
 * a class resource. Hidden, shown again, or deleted, from the console's list
 * of contents or from a report about one.
 *
 * The screen's own queue (moderation.repository) decides what the filter
 * flagged; this is the rest: what got through, what somebody reported, what a
 * moderator spotted. Content still waiting in that queue is decided there,
 * not here: a restore from this side would put back a message the queue then
 * destroys, or the other way round.
 *
 * One vocabulary for the surfaces: the database's ContentReportSurface, which
 * names the reports too, so a report leads to its content without a mapping
 * nobody keeps in step.
 */

export const CONTENT_SURFACES = [
  "FORUM_POST",
  "LESSON_QUESTION",
  "LESSON_ANSWER",
  "CHALLENGE_WRITEUP",
  "CLASS_RESOURCE",
  "DIRECT_MESSAGE",
] as const satisfies readonly ContentReportSurface[];

export type ContentSurface = (typeof CONTENT_SURFACES)[number];

// Fails to compile when the schema gains a surface this list does not have.
const everySurfaceListed: [Exclude<ContentReportSurface, ContentSurface>] extends [never]
  ? true
  : never = true;
// eslint-disable-next-line @typescript-eslint/no-meaningless-void-operator -- marks the compile-time check as used; it has no runtime value to discard.
void everySurfaceListed;

/** What the journal calls each gesture. */
export const CONTENT_AUDIT_ACTION = AUDIT_ACTION.content;

export type ContentGesture = "hide" | "restore" | "delete";

export interface ContentAuthor {
  id: string;
  username: string | null;
  displayName: string;
  /** The stored avatar, a marker or a path: the console resolves it to show the picture. */
  avatarUrl: string | null;
}

/** One piece of published content, as the console and the reports read it. */
export interface ModeratedContent {
  surface: ContentSurface;
  id: string;
  /** As written: the title and the body together for a question or a resource. */
  text: string;
  isHidden: boolean;
  createdAt: Date;
  /** Null once the author's account is erased. */
  author: ContentAuthor | null;
  /** Where it lives, in words. */
  context: string;
  /** Its page on the learner site; null for a class resource, which has none of its own. */
  learnerPath: string | null;
  /** Its page in the console, when it has one: a class resource's class. */
  consolePath: string | null;
  /**
   * A forum message that opens its thread. Hiding it hides the thread and
   * deleting it deletes the thread with its replies: a thread whose question
   * is gone is not a thread.
   */
  opensThread: boolean;
  /** The thread of a forum message; null for anything else. */
  threadId: string | null;
  /** The replies that go with a thread's opening message, or a question's answers. */
  replies: number;
  /**
   * A hidden forum message the moderation did not hide: its author withdrew
   * it, and that is final, so the console never shows it again. The screen's
   * holds read the same until their review, and pendingReview, which the
   * console checks first, tells them apart. False everywhere else: the other
   * surfaces are only ever hidden by the screen or by the console.
   */
  authorWithdrew: boolean;
}

/** The content, and whether the screen's queue still holds a decision about it. */
export interface ReviewableContent extends ModeratedContent {
  /** Still in the screen's queue: decided there, not from the console's lists. */
  pendingReview: boolean;
}

/** A row of the console's list: the content, and what is waiting on it. */
export interface ConsoleContentRow extends ReviewableContent {
  /** Open reports about it. */
  openReports: number;
}

export interface ConsoleContentQuery extends ConsolePage {
  surface: ContentSurface;
  /** True for the hidden ones, false for the visible ones, undefined for both. */
  hidden: boolean | undefined;
  /** Searched in the text, where it lives and the author's names. */
  q: string;
  /**
   * Only what this account wrote: the account itself, not a search on its
   * name, which also finds other people's messages that quote or resemble it.
   */
  authorId?: string | undefined;
}

export interface ContentNotice {
  title: string;
  body: string;
}

export type ContentGestureResult =
  | { ok: true; content: ModeratedContent; reportsClosed: number }
  | { ok: false; reason: "NOT_FOUND" | "UNCHANGED" | "PENDING_REVIEW" | "AUTHOR_WITHDRAWN" };

export type Db = Prisma.TransactionClient;

/** A row removed by a deletion, its own or by the cascade: its reports are closed. */
export interface RemovedRow {
  surface: ContentSurface;
  id: string;
}

/**
 * Closes, as DELETED, the open reports about rows a deletion took, in the
 * deletion's own transaction: the console's, and the screen's queue when it
 * destroys what it held. How many it closed.
 *
 * Without it a report outlives its content: the sidebar counts it, and the
 * report queue says its author or a teacher removed it, which nobody did.
 */
export async function closeReportsOfRemoved(
  db: Db,
  removed: readonly RemovedRow[],
  actorId: string,
  now: Date = new Date(),
): Promise<number> {
  let closed = 0;
  for (const surface of CONTENT_SURFACES) {
    const ids = removed.filter((r) => r.surface === surface).map((r) => r.id);
    if (ids.length === 0) continue;
    const { count } = await db.contentReport.updateMany({
      where: { surface, contentId: { in: ids }, status: "OPEN" },
      data: { status: "DELETED", resolvedAt: now, resolvedById: actorId },
    });
    closed += count;
  }
  return closed;
}

export const AUTHOR = {
  select: { id: true, username: true, displayName: true, avatarUrl: true },
} as const;

export const contains = (q: string): Prisma.StringFilter => ({ contains: q, mode: "insensitive" });

export function authorMatches(q: string): Prisma.UserWhereInput {
  return { OR: [{ username: contains(q) }, { displayName: contains(q) }] };
}

export function hiddenFilter(hidden: boolean | undefined): { isHidden?: boolean } {
  return hidden === undefined ? {} : { isHidden: hidden };
}

/** Whether the screen's queue still holds a decision about any of these rows. */
export async function pendingIn(db: Db, contentIds: string[]): Promise<Set<string>> {
  if (contentIds.length === 0) return new Set();
  const rows = await db.moderationEvent.findMany({
    where: { contentId: { in: contentIds }, outcome: "PENDING" },
    select: { contentId: true },
  });
  return new Set(rows.flatMap((r) => (r.contentId === null ? [] : [r.contentId])));
}

/** These contents, each with whether the screen's queue still holds it. */
export async function withPending(
  db: Db,
  handler: SurfaceHandler,
  contents: ModeratedContent[],
): Promise<ReviewableContent[]> {
  const pending = await pendingIn(
    db,
    contents.flatMap((content) => handler.reviewIds(content)),
  );
  return contents.map((content) => ({
    ...content,
    pendingReview: handler.reviewIds(content).some((id) => pending.has(id)),
  }));
}

/**
 * Puts a thread's reply count back to what is under it: the visible messages
 * after the opening one.
 *
 * Counted rather than nudged up or down, because the paths that hide a reply
 * do not agree on it: a reply the screen held never counted, an edit the
 * screen took down still does. A count read from the rows cannot drift.
 */
export async function recountForumReplies(db: Db, topicId: string): Promise<void> {
  const first = await db.forumPost.findFirst({
    where: { topicId },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  const replies =
    first === null
      ? 0
      : await db.forumPost.count({ where: { topicId, isHidden: false, id: { not: first.id } } });
  await db.forumTopic.updateMany({ where: { id: topicId }, data: { replyCount: replies } });
}

export interface SurfaceHandler {
  /** The rows of these ids that still exist. */
  read(db: Db, ids: string[]): Promise<ModeratedContent[]>;
  count(where: ConsoleContentQuery): Promise<number>;
  list(
    where: ConsoleContentQuery,
    window: { skip: number; take: number },
  ): Promise<ModeratedContent[]>;
  /** True when the row changed. */
  setHidden(db: Db, id: string, hidden: boolean): Promise<boolean>;
  /** What went: nothing when the row was already gone. */
  destroy(db: Db, id: string): Promise<RemovedRow[]>;
  /** The author, when this viewer can see the content; null when they cannot. */
  reportable(viewerId: string, id: string): Promise<{ authorId: string | null } | null>;
  /** The ids of the rows this account wrote, hidden or not. */
  authoredBy(userId: string): Promise<string[]>;
  /** The ids a pending decision of the screen may be attached to. */
  reviewIds(content: ModeratedContent): string[];
}
