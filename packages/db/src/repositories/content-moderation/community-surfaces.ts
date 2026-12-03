import type { Prisma } from "@prisma/client";
import { prisma } from "../../prisma.js";
import { LIVE_CLASS_FILTER, classRepository } from "../class.repository.js";
import {
  AUTHOR,
  authorMatches,
  contains,
  hiddenFilter,
  type ConsoleContentQuery,
  type ModeratedContent,
  type SurfaceHandler,
} from "./shared.js";

const WRITEUP_SELECT = {
  id: true,
  content: true,
  isHidden: true,
  createdAt: true,
  user: AUTHOR,
  challenge: { select: { title: true, slug: true } },
} satisfies Prisma.ChallengeWriteupSelect;

type WriteupRow = Prisma.ChallengeWriteupGetPayload<{ select: typeof WRITEUP_SELECT }>;

function writeupContent(row: WriteupRow): ModeratedContent {
  return {
    surface: "CHALLENGE_WRITEUP",
    id: row.id,
    text: row.content,
    isHidden: row.isHidden,
    createdAt: row.createdAt,
    author: row.user,
    context: `Défi « ${row.challenge.title} »`,
    learnerPath: `/challenges/${row.challenge.slug}`,
    consolePath: null,
    opensThread: false,
    threadId: null,
    replies: 0,
    authorWithdrew: false,
  };
}

function writeupWhere(query: ConsoleContentQuery): Prisma.ChallengeWriteupWhereInput {
  return {
    ...hiddenFilter(query.hidden),
    ...(query.authorId !== undefined && { userId: query.authorId }),
    ...(query.q !== "" && {
      OR: [
        { content: contains(query.q) },
        { challenge: { title: contains(query.q) } },
        { user: authorMatches(query.q) },
      ],
    }),
  };
}

export const challengeWriteupHandler: SurfaceHandler = {
  async read(db, ids) {
    const rows = await db.challengeWriteup.findMany({
      where: { id: { in: ids } },
      select: WRITEUP_SELECT,
    });
    return rows.map(writeupContent);
  },
  count: (query) => prisma.challengeWriteup.count({ where: writeupWhere(query) }),
  async list(query, window) {
    const rows = await prisma.challengeWriteup.findMany({
      where: writeupWhere(query),
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      ...window,
      select: WRITEUP_SELECT,
    });
    return rows.map(writeupContent);
  },
  async setHidden(db, id, hidden) {
    // Marked as the moderation's, so that its author publishing again does
    // not bring it back (writeupRepository.upsert): only the console does.
    const { count } = await db.challengeWriteup.updateMany({
      where: { id, isHidden: !hidden },
      data: { isHidden: hidden, hiddenByModeration: hidden },
    });
    return count > 0;
  },
  async destroy(db, id) {
    const { count } = await db.challengeWriteup.deleteMany({ where: { id } });
    return count === 0 ? [] : [{ surface: "CHALLENGE_WRITEUP", id }];
  },
  async reportable(viewerId, id) {
    // A solution is read only by the others who solved its challenge: the
    // rule of writeupBoardFor, and so the rule of who can report one.
    const row = await prisma.challengeWriteup.findFirst({
      where: { id, isHidden: false, challenge: { isActive: true } },
      select: { userId: true, challengeId: true },
    });
    if (row === null) return null;
    const progress = await prisma.userChallengeProgress.findUnique({
      where: { userId_challengeId: { userId: viewerId, challengeId: row.challengeId } },
      select: { status: true },
    });
    return progress?.status === "COMPLETED" ? { authorId: row.userId } : null;
  },
  async authoredBy(userId) {
    const rows = await prisma.challengeWriteup.findMany({
      where: { userId },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  },
  reviewIds: (content) => [content.id],
};

const RESOURCE_SELECT = {
  id: true,
  title: true,
  body: true,
  url: true,
  isHidden: true,
  createdAt: true,
  createdBy: AUTHOR,
  class: { select: { id: true, name: true } },
} satisfies Prisma.ClassResourceSelect;

type ResourceRow = Prisma.ClassResourceGetPayload<{ select: typeof RESOURCE_SELECT }>;

function resourceContent(row: ResourceRow): ModeratedContent {
  const parts = [row.title, row.body ?? "", row.url ?? ""].filter((p) => p.trim() !== "");
  return {
    surface: "CLASS_RESOURCE",
    id: row.id,
    text: parts.join("\n\n"),
    isHidden: row.isHidden,
    createdAt: row.createdAt,
    author: row.createdBy,
    context: `Classe « ${row.class.name} »`,
    learnerPath: null,
    consolePath: `/classes/${row.class.id}`,
    opensThread: false,
    threadId: null,
    replies: 0,
    authorWithdrew: false,
  };
}

function resourceWhere(query: ConsoleContentQuery): Prisma.ClassResourceWhereInput {
  return {
    ...hiddenFilter(query.hidden),
    ...(query.authorId !== undefined && { createdById: query.authorId }),
    ...(query.q !== "" && {
      OR: [
        { title: contains(query.q) },
        { body: contains(query.q) },
        { url: contains(query.q) },
        { class: { name: contains(query.q) } },
        { createdBy: authorMatches(query.q) },
      ],
    }),
  };
}

export const classResourceHandler: SurfaceHandler = {
  async read(db, ids) {
    const rows = await db.classResource.findMany({
      where: { id: { in: ids } },
      select: RESOURCE_SELECT,
    });
    return rows.map(resourceContent);
  },
  count: (query) => prisma.classResource.count({ where: resourceWhere(query) }),
  async list(query, window) {
    const rows = await prisma.classResource.findMany({
      where: resourceWhere(query),
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      ...window,
      select: RESOURCE_SELECT,
    });
    return rows.map(resourceContent);
  },
  async setHidden(db, id, hidden) {
    const { count } = await db.classResource.updateMany({
      where: { id, isHidden: !hidden },
      data: { isHidden: hidden },
    });
    return count > 0;
  },
  async destroy(db, id) {
    const { count } = await db.classResource.deleteMany({ where: { id } });
    return count === 0 ? [] : [{ surface: "CLASS_RESOURCE", id }];
  },
  async reportable(viewerId, id) {
    // A student of the class, reading it as the class page shows it: released,
    // and once the lesson is done when it waits for that.
    const row = await prisma.classResource.findFirst({
      where: { id, isHidden: false },
      select: { classId: true, createdById: true },
    });
    if (row === null) return null;
    const member = await prisma.classMember.findFirst({
      where: { classId: row.classId, userId: viewerId, class: LIVE_CLASS_FILTER },
      select: { userId: true },
    });
    if (member === null) return null;
    const readable = await classRepository.listResourcesForStudent(viewerId, [row.classId]);
    return readable.some((r) => r.id === id) ? { authorId: row.createdById } : null;
  },
  async authoredBy(userId) {
    const rows = await prisma.classResource.findMany({
      where: { createdById: userId },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  },
  reviewIds: (content) => [content.id],
};

//
// Two learners' conversation is theirs. A message reaches the console only
// once its recipient reports it, and only that message: the lists, the counts
// and an author's record all read the reported ones alone, never a thread.

const MESSAGE_SELECT = {
  id: true,
  body: true,
  isHidden: true,
  createdAt: true,
  sender: AUTHOR,
} satisfies Prisma.DirectMessageSelect;

type MessageRow = Prisma.DirectMessageGetPayload<{ select: typeof MESSAGE_SELECT }>;

function messageContent(row: MessageRow): ModeratedContent {
  return {
    surface: "DIRECT_MESSAGE",
    id: row.id,
    text: row.body,
    isHidden: row.isHidden,
    createdAt: row.createdAt,
    author: row.sender,
    context: "Message privé signalé par son destinataire",
    learnerPath: null,
    consolePath: null,
    opensThread: false,
    threadId: null,
    replies: 0,
    authorWithdrew: false,
  };
}

/** The ids of the messages somebody reported: all the console may read of them. */
async function reportedMessageIds(): Promise<string[]> {
  const rows = await prisma.contentReport.findMany({
    where: { surface: "DIRECT_MESSAGE" },
    distinct: ["contentId"],
    select: { contentId: true },
  });
  return rows.map((r) => r.contentId);
}

async function messageWhere(query: ConsoleContentQuery): Promise<Prisma.DirectMessageWhereInput> {
  return {
    id: { in: await reportedMessageIds() },
    fromTeam: false,
    ...hiddenFilter(query.hidden),
    ...(query.authorId !== undefined && { senderId: query.authorId }),
    ...(query.q !== "" && {
      OR: [{ body: contains(query.q) }, { sender: authorMatches(query.q) }],
    }),
  };
}

export const directMessageHandler: SurfaceHandler = {
  async read(db, ids) {
    const rows = await db.directMessage.findMany({
      where: { id: { in: ids } },
      select: MESSAGE_SELECT,
    });
    return rows.map(messageContent);
  },
  count: async (query) => prisma.directMessage.count({ where: await messageWhere(query) }),
  async list(query, window) {
    const rows = await prisma.directMessage.findMany({
      where: await messageWhere(query),
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      ...window,
      select: MESSAGE_SELECT,
    });
    return rows.map(messageContent);
  },
  async setHidden(db, id, hidden) {
    const { count } = await db.directMessage.updateMany({
      where: { id, isHidden: !hidden },
      data: { isHidden: hidden },
    });
    return count > 0;
  },
  async destroy(db, id) {
    const { count } = await db.directMessage.deleteMany({ where: { id } });
    return count === 0 ? [] : [{ surface: "DIRECT_MESSAGE", id }];
  },
  async reportable(viewerId, id) {
    // The recipient, reading it: a learner's message, still shown, in a
    // conversation the viewer is the other side of.
    const row = await prisma.directMessage.findFirst({
      where: {
        id,
        isHidden: false,
        fromTeam: false,
        conversation: { OR: [{ userAId: viewerId }, { userBId: viewerId }] },
      },
      select: { senderId: true },
    });
    return row === null ? null : { authorId: row.senderId };
  },
  async authoredBy(userId) {
    const rows = await prisma.directMessage.findMany({
      where: { senderId: userId, fromTeam: false, id: { in: await reportedMessageIds() } },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  },
  reviewIds: (content) => [content.id],
};
