import type { Prisma } from "@prisma/client";
import { prisma } from "../../prisma.js";
import { lessonsVisibleTo } from "../lesson.repository.js";
import {
  AUTHOR,
  authorMatches,
  contains,
  hiddenFilter,
  recountForumReplies,
  type ConsoleContentQuery,
  type Db,
  type ModeratedContent,
  type RemovedRow,
  type SurfaceHandler,
} from "./shared.js";

const FORUM_POST_SELECT = {
  id: true,
  content: true,
  isHidden: true,
  hiddenByModeration: true,
  createdAt: true,
  author: AUTHOR,
  topic: {
    select: {
      id: true,
      title: true,
      slug: true,
      replyCount: true,
      category: { select: { slug: true } },
      posts: { orderBy: { createdAt: "asc" }, take: 1, select: { id: true } },
    },
  },
} satisfies Prisma.ForumPostSelect;

type ForumPostRow = Prisma.ForumPostGetPayload<{ select: typeof FORUM_POST_SELECT }>;

function forumPostContent(row: ForumPostRow): ModeratedContent {
  const opensThread = row.topic.posts[0]?.id === row.id;
  return {
    surface: "FORUM_POST",
    id: row.id,
    text: row.content,
    isHidden: row.isHidden,
    createdAt: row.createdAt,
    author: row.author,
    context: `${opensThread ? "Ouvre le sujet" : "Dans le sujet"} « ${row.topic.title} »`,
    learnerPath: `/forum/${row.topic.category.slug}/${row.topic.slug}`,
    consolePath: null,
    opensThread,
    threadId: row.topic.id,
    replies: opensThread ? row.topic.replyCount : 0,
    authorWithdrew: row.isHidden && !row.hiddenByModeration,
  };
}

function forumPostWhere(query: ConsoleContentQuery): Prisma.ForumPostWhereInput {
  return {
    ...hiddenFilter(query.hidden),
    ...(query.authorId !== undefined && { authorId: query.authorId }),
    ...(query.q !== "" && {
      OR: [
        { content: contains(query.q) },
        { topic: { title: contains(query.q) } },
        { author: authorMatches(query.q) },
      ],
    }),
  };
}

/** The topic of a forum message, and whether that message opens it. */
async function forumPlace(
  db: Db,
  id: string,
): Promise<{ topicId: string; opensThread: boolean; isHidden: boolean } | null> {
  const post = await db.forumPost.findUnique({
    where: { id },
    select: { topicId: true, isHidden: true },
  });
  if (post === null) return null;
  const first = await db.forumPost.findFirst({
    where: { topicId: post.topicId },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return { topicId: post.topicId, opensThread: first?.id === id, isHidden: post.isHidden };
}

export const forumPostHandler: SurfaceHandler = {
  async read(db, ids) {
    const rows = await db.forumPost.findMany({
      where: { id: { in: ids } },
      select: FORUM_POST_SELECT,
    });
    return rows.map(forumPostContent);
  },
  count: (query) => prisma.forumPost.count({ where: forumPostWhere(query) }),
  async list(query, window) {
    const rows = await prisma.forumPost.findMany({
      where: forumPostWhere(query),
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      ...window,
      select: FORUM_POST_SELECT,
    });
    return rows.map(forumPostContent);
  },
  async setHidden(db, id, hidden) {
    const place = await forumPlace(db, id);
    if (place === null || place.isHidden === hidden) return false;
    // Marked as the moderation's when hidden, and shown again only when it
    // is, in the same statement: a message its author withdrew stays down.
    const { count } = await db.forumPost.updateMany({
      where: hidden ? { id, isHidden: false } : { id, isHidden: true, hiddenByModeration: true },
      data: { isHidden: hidden, hiddenByModeration: hidden },
    });
    if (count === 0) return false;
    // The opening message carries the thread; a reply moves the count.
    if (place.opensThread) {
      await db.forumTopic.updateMany({ where: { id: place.topicId }, data: { isHidden: hidden } });
    }
    await recountForumReplies(db, place.topicId);
    return true;
  },
  async destroy(db, id) {
    const place = await forumPlace(db, id);
    if (place === null) return [];
    if (place.opensThread) {
      const posts = await db.forumPost.findMany({
        where: { topicId: place.topicId },
        select: { id: true },
      });
      // The thread goes with its question, and its replies by the cascade.
      await db.forumTopic.deleteMany({ where: { id: place.topicId } });
      return posts.map((p) => ({ surface: "FORUM_POST", id: p.id }));
    }
    const { count } = await db.forumPost.deleteMany({ where: { id } });
    if (count === 0) return [];
    await recountForumReplies(db, place.topicId);
    return [{ surface: "FORUM_POST", id }];
  },
  async reportable(_viewerId, id) {
    // The forum is the whole platform's: anybody signed in reads what is up.
    const row = await prisma.forumPost.findFirst({
      where: { id, isHidden: false, topic: { isHidden: false } },
      select: { authorId: true },
    });
    return row === null ? null : { authorId: row.authorId };
  },
  async authoredBy(userId) {
    const rows = await prisma.forumPost.findMany({
      where: { authorId: userId },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  },
  reviewIds(content) {
    // A thread the screen held is recorded against its topic.
    return content.opensThread && content.threadId !== null
      ? [content.id, content.threadId]
      : [content.id];
  },
};

const QUESTION_SELECT = {
  id: true,
  title: true,
  content: true,
  isHidden: true,
  createdAt: true,
  user: AUTHOR,
  lesson: { select: { title: true, slug: true } },
  _count: { select: { answers: true } },
} satisfies Prisma.LessonQuestionSelect;

type QuestionRow = Prisma.LessonQuestionGetPayload<{ select: typeof QUESTION_SELECT }>;

function questionContent(row: QuestionRow): ModeratedContent {
  return {
    surface: "LESSON_QUESTION",
    id: row.id,
    text: `${row.title}\n\n${row.content}`,
    isHidden: row.isHidden,
    createdAt: row.createdAt,
    author: row.user,
    context: `Leçon « ${row.lesson.title} »`,
    learnerPath: `/lessons/${row.lesson.slug}`,
    consolePath: null,
    opensThread: false,
    threadId: null,
    replies: row._count.answers,
    authorWithdrew: false,
  };
}

function questionWhere(query: ConsoleContentQuery): Prisma.LessonQuestionWhereInput {
  return {
    ...hiddenFilter(query.hidden),
    ...(query.authorId !== undefined && { userId: query.authorId }),
    ...(query.q !== "" && {
      OR: [
        { title: contains(query.q) },
        { content: contains(query.q) },
        { lesson: { title: contains(query.q) } },
        { user: authorMatches(query.q) },
      ],
    }),
  };
}

export const lessonQuestionHandler: SurfaceHandler = {
  async read(db, ids) {
    const rows = await db.lessonQuestion.findMany({
      where: { id: { in: ids } },
      select: QUESTION_SELECT,
    });
    return rows.map(questionContent);
  },
  count: (query) => prisma.lessonQuestion.count({ where: questionWhere(query) }),
  async list(query, window) {
    const rows = await prisma.lessonQuestion.findMany({
      where: questionWhere(query),
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      ...window,
      select: QUESTION_SELECT,
    });
    return rows.map(questionContent);
  },
  async setHidden(db, id, hidden) {
    const { count } = await db.lessonQuestion.updateMany({
      where: { id, isHidden: !hidden },
      data: { isHidden: hidden },
    });
    return count > 0;
  },
  async destroy(db, id) {
    const answers = await db.lessonAnswer.findMany({
      where: { questionId: id },
      select: { id: true },
    });
    // Its answers go with it, by the cascade on the foreign key.
    const { count } = await db.lessonQuestion.deleteMany({ where: { id } });
    if (count === 0) return [];
    return [
      { surface: "LESSON_QUESTION", id },
      ...answers.map((a): RemovedRow => ({ surface: "LESSON_ANSWER", id: a.id })),
    ];
  },
  async reportable(viewerId, id) {
    const row = await prisma.lessonQuestion.findFirst({
      where: { id, isHidden: false, lesson: lessonsVisibleTo(viewerId) },
      select: { userId: true },
    });
    return row === null ? null : { authorId: row.userId };
  },
  async authoredBy(userId) {
    const rows = await prisma.lessonQuestion.findMany({
      where: { userId },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  },
  reviewIds: (content) => [content.id],
};

const ANSWER_SELECT = {
  id: true,
  content: true,
  isHidden: true,
  createdAt: true,
  user: AUTHOR,
  question: { select: { title: true, lesson: { select: { title: true, slug: true } } } },
} satisfies Prisma.LessonAnswerSelect;

type AnswerRow = Prisma.LessonAnswerGetPayload<{ select: typeof ANSWER_SELECT }>;

function answerContent(row: AnswerRow): ModeratedContent {
  return {
    surface: "LESSON_ANSWER",
    id: row.id,
    text: row.content,
    isHidden: row.isHidden,
    createdAt: row.createdAt,
    author: row.user,
    context: `Réponse à « ${row.question.title} », leçon « ${row.question.lesson.title} »`,
    learnerPath: `/lessons/${row.question.lesson.slug}`,
    consolePath: null,
    opensThread: false,
    threadId: null,
    replies: 0,
    authorWithdrew: false,
  };
}

function answerWhere(query: ConsoleContentQuery): Prisma.LessonAnswerWhereInput {
  return {
    ...hiddenFilter(query.hidden),
    ...(query.authorId !== undefined && { userId: query.authorId }),
    ...(query.q !== "" && {
      OR: [
        { content: contains(query.q) },
        { question: { title: contains(query.q) } },
        { user: authorMatches(query.q) },
      ],
    }),
  };
}

export const lessonAnswerHandler: SurfaceHandler = {
  async read(db, ids) {
    const rows = await db.lessonAnswer.findMany({
      where: { id: { in: ids } },
      select: ANSWER_SELECT,
    });
    return rows.map(answerContent);
  },
  count: (query) => prisma.lessonAnswer.count({ where: answerWhere(query) }),
  async list(query, window) {
    const rows = await prisma.lessonAnswer.findMany({
      where: answerWhere(query),
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      ...window,
      select: ANSWER_SELECT,
    });
    return rows.map(answerContent);
  },
  async setHidden(db, id, hidden) {
    const [answer] = await db.lessonAnswer.updateManyAndReturn({
      where: { id, isHidden: !hidden },
      data: { isHidden: hidden },
      select: { questionId: true, isAccepted: true },
    });
    if (answer === undefined) return false;
    // The accepted answer is what resolves its question: out of sight, the
    // question is open again for its readers, and resolved again with it.
    if (answer.isAccepted) {
      await db.lessonQuestion.updateMany({
        where: { id: answer.questionId },
        data: { isResolved: !hidden },
      });
    }
    return true;
  },
  async destroy(db, id) {
    const answer = await db.lessonAnswer.findUnique({
      where: { id },
      select: { questionId: true, isAccepted: true },
    });
    if (answer === null) return [];
    const { count } = await db.lessonAnswer.deleteMany({ where: { id } });
    if (count === 0) return [];
    if (answer.isAccepted) {
      await db.lessonQuestion.updateMany({
        where: { id: answer.questionId },
        data: { isResolved: false },
      });
    }
    return [{ surface: "LESSON_ANSWER", id }];
  },
  async reportable(viewerId, id) {
    const row = await prisma.lessonAnswer.findFirst({
      where: {
        id,
        isHidden: false,
        question: { isHidden: false, lesson: lessonsVisibleTo(viewerId) },
      },
      select: { userId: true },
    });
    return row === null ? null : { authorId: row.userId };
  },
  async authoredBy(userId) {
    const rows = await prisma.lessonAnswer.findMany({ where: { userId }, select: { id: true } });
    return rows.map((row) => row.id);
  },
  reviewIds: (content) => [content.id],
};
