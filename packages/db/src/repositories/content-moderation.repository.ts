import { prisma } from "../prisma.js";
import { readSlice, type ConsoleSlice } from "./console-page.js";
import {
  CONTENT_AUDIT_ACTION,
  CONTENT_SURFACES,
  closeReportsOfRemoved,
  pendingIn,
  recountForumReplies,
  withPending,
  type ConsoleContentQuery,
  type ConsoleContentRow,
  type ContentAuthor,
  type ContentGesture,
  type ContentGestureResult,
  type ContentNotice,
  type ContentSurface,
  type Db,
  type ModeratedContent,
  type RemovedRow,
  type ReviewableContent,
  type SurfaceHandler,
} from "./content-moderation/shared.js";
import {
  forumPostHandler,
  lessonAnswerHandler,
  lessonQuestionHandler,
} from "./content-moderation/forum-and-qa.js";
import {
  challengeWriteupHandler,
  classResourceHandler,
  directMessageHandler,
} from "./content-moderation/community-surfaces.js";

export {
  CONTENT_AUDIT_ACTION,
  CONTENT_SURFACES,
  closeReportsOfRemoved,
  recountForumReplies,
  type ConsoleContentQuery,
  type ConsoleContentRow,
  type ContentAuthor,
  type ContentGesture,
  type ContentGestureResult,
  type ContentNotice,
  type ContentSurface,
  type ModeratedContent,
  type RemovedRow,
  type ReviewableContent,
};

const HANDLERS: Record<ContentSurface, SurfaceHandler> = {
  FORUM_POST: forumPostHandler,
  LESSON_QUESTION: lessonQuestionHandler,
  LESSON_ANSWER: lessonAnswerHandler,
  CHALLENGE_WRITEUP: challengeWriteupHandler,
  CLASS_RESOURCE: classResourceHandler,
  DIRECT_MESSAGE: directMessageHandler,
};

async function readOne(
  db: Db,
  surface: ContentSurface,
  id: string,
): Promise<ModeratedContent | null> {
  const [content] = await HANDLERS[surface].read(db, [id]);
  return content ?? null;
}

/** A short copy of the text for the journal: the only one left after a deletion. */
function journalExcerpt(text: string): string {
  return text.length <= 300 ? text : `${text.slice(0, 299)}…`;
}

export const contentModerationRepository = {
  /**
   * The rows of these ids that still exist, for the report queue, each with
   * whether the screen's queue still holds it.
   */
  async read(surface: ContentSurface, ids: string[]): Promise<ReviewableContent[]> {
    if (ids.length === 0) return [];
    const handler = HANDLERS[surface];
    return withPending(prisma, handler, await handler.read(prisma, ids));
  },

  /**
   * Who wrote a piece of content this viewer can see, or null when they
   * cannot: hidden, gone, or out of their reach (a lesson of another class, a
   * solution to a challenge they have not solved, a resource of a class they
   * are not in). The same rules as the pages that show it.
   */
  async reportable(
    surface: ContentSurface,
    id: string,
    viewerId: string,
  ): Promise<{ authorId: string | null } | null> {
    return HANDLERS[surface].reportable(viewerId, id);
  },

  /**
   * Everything this account published, by surface: the ids, hidden or not.
   * What the reports about an author are looked up by (contentReportRepository):
   * a report names a content, and only the content's own table knows who
   * wrote it.
   */
  async authoredBy(userId: string): Promise<{ surface: ContentSurface; ids: string[] }[]> {
    return Promise.all(
      CONTENT_SURFACES.map(async (surface) => ({
        surface,
        ids: await HANDLERS[surface].authoredBy(userId),
      })),
    );
  },

  /**
   * One page of one surface, newest first, with the open reports and the
   * screen's pending decisions of the rows on it.
   */
  async listForConsole(query: ConsoleContentQuery): Promise<ConsoleSlice<ConsoleContentRow>> {
    const handler = HANDLERS[query.surface];
    const slice = await readSlice(
      query,
      () => handler.count(query),
      (window) => handler.list(query, window),
    );
    const ids = slice.rows.map((r) => r.id);
    const [reports, rows] = await Promise.all([
      ids.length === 0
        ? Promise.resolve([])
        : prisma.contentReport.groupBy({
            by: ["contentId"],
            where: { surface: query.surface, contentId: { in: ids }, status: "OPEN" },
            _count: { _all: true },
          }),
      withPending(prisma, handler, slice.rows),
    ]);
    const open = new Map(reports.map((r) => [r.contentId, r._count._all]));
    return {
      ...slice,
      rows: rows.map((row) => ({ ...row, openReports: open.get(row.id) ?? 0 })),
    };
  },

  /**
   * Hides, shows again or deletes one piece of content, with what goes with
   * it, in one transaction: the open reports about it closed (HIDDEN, or
   * DELETED for every row the deletion took), the journal's row, and the
   * author's notice.
   *
   * Refused, changing nothing, when the content is gone, already in the
   * state asked for (a second click, or a second moderator), still waiting
   * in the screen's queue, or, to be shown again, withdrawn by its author.
   */
  async apply(input: {
    surface: ContentSurface;
    id: string;
    gesture: ContentGesture;
    actorId: string;
    /** For the author; null to tell nobody. */
    notice: ContentNotice | null;
  }): Promise<ContentGestureResult> {
    const handler = HANDLERS[input.surface];
    return prisma.$transaction(async (tx): Promise<ContentGestureResult> => {
      const content = await readOne(tx, input.surface, input.id);
      if (content === null) return { ok: false, reason: "NOT_FOUND" };
      if ((await pendingIn(tx, handler.reviewIds(content))).size > 0) {
        return { ok: false, reason: "PENDING_REVIEW" };
      }
      if (input.gesture === "restore" && content.authorWithdrew) {
        return { ok: false, reason: "AUTHOR_WITHDRAWN" };
      }

      const now = new Date();
      let reportsClosed = 0;
      if (input.gesture === "delete") {
        const removed = await handler.destroy(tx, input.id);
        if (removed.length === 0) return { ok: false, reason: "NOT_FOUND" };
        reportsClosed = await closeReportsOfRemoved(tx, removed, input.actorId, now);
      } else {
        const hidden = input.gesture === "hide";
        if (!(await handler.setHidden(tx, input.id, hidden))) {
          return { ok: false, reason: "UNCHANGED" };
        }
        if (hidden) {
          const { count } = await tx.contentReport.updateMany({
            where: { surface: input.surface, contentId: input.id, status: "OPEN" },
            data: { status: "HIDDEN", resolvedAt: now, resolvedById: input.actorId },
          });
          reportsClosed = count;
        }
      }

      await tx.auditLog.create({
        data: {
          actorId: input.actorId,
          action: CONTENT_AUDIT_ACTION[input.gesture],
          targetType: input.surface,
          targetId: input.id,
          metadata: {
            authorId: content.author?.id ?? null,
            context: content.context,
            excerpt: journalExcerpt(content.text),
            reportsClosed,
            ...(content.opensThread && { opensThread: true, replies: content.replies }),
          },
        },
      });

      if (input.notice !== null && content.author !== null && content.author.id !== input.actorId) {
        await tx.notification.create({
          data: {
            userId: content.author.id,
            type: "MODERATION_ALERT",
            title: input.notice.title,
            body: input.notice.body,
            metadata: { gesture: input.gesture, surface: input.surface },
          },
        });
      }

      return { ok: true, content, reportsClosed };
    });
  },

  /**
   * Closes the open reports about one piece of content and leaves it as it
   * is: it was read, and kept. Journalled with how many it closed; nothing is
   * written when there was nothing open.
   */
  async dismissReports(input: {
    surface: ContentSurface;
    id: string;
    actorId: string;
  }): Promise<number> {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.contentReport.updateMany({
        where: { surface: input.surface, contentId: input.id, status: "OPEN" },
        data: { status: "DISMISSED", resolvedAt: new Date(), resolvedById: input.actorId },
      });
      if (count > 0) {
        await tx.auditLog.create({
          data: {
            actorId: input.actorId,
            action: CONTENT_AUDIT_ACTION.dismiss,
            targetType: input.surface,
            targetId: input.id,
            metadata: { reportsClosed: count },
          },
        });
      }
      return count;
    });
  },
};
