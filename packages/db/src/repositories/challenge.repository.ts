import { AUDIT_ACTION } from "../audit-actions.js";
import { prisma } from "../prisma.js";
import type { Category, Difficulty, ChallengeType, Prisma, ProgressStatus } from "@prisma/client";

export interface ChallengeWithProgress {
  id: string;
  refCode: string;
  slug: string;
  title: string;
  description: string;
  category: Category;
  difficulty: Difficulty;
  type: ChallengeType;
  xpReward: number;
  timeLimitMin: number;
  maxAttempts: number;
  isActive: boolean;
  orderIndex: number;
  prerequisiteId: string | null;
  /** The prerequisite's slug, to send the learner there. */
  prerequisiteSlug: string | null;
  /** The machine's files, as stored ({{FLAG}} placeholders, never a flag). */
  machine: unknown;
  attachmentUrl: string | null;
  resourceUrl: string | null;
  hintCount: number;
  userStatus: ProgressStatus | null;
  userAttempts: number;
  userCompletedAt: Date | null;
  /** The XP the solve was worth, the week's bonus included; null before it. */
  userXpEarned: number | null;
}

/**
 * The catalogue's order: the author's, then the oldest first. The challenge of
 * the week takes its turn in it (@cyberlearn/lib/challenges/weekly), so the
 * page and the XP credit must read the same one.
 */
const CATALOGUE_ORDER = [{ orderIndex: "asc" as const }, { createdAt: "asc" as const }];

export const challengeRepository = {
  async findAllActive(userId: string): Promise<ChallengeWithProgress[]> {
    const challenges = await prisma.challenge.findMany({
      where: { isActive: true },
      orderBy: CATALOGUE_ORDER,
      select: {
        id: true,
        refCode: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        difficulty: true,
        type: true,
        xpReward: true,
        timeLimitMin: true,
        maxAttempts: true,
        isActive: true,
        orderIndex: true,
        prerequisiteId: true,
        prerequisite: { select: { slug: true } },
        machine: true,
        attachmentUrl: true,
        resourceUrl: true,
        _count: { select: { hints: true } },
        progress: {
          where: { userId },
          select: { status: true, attempts: true, completedAt: true, xpEarned: true },
          take: 1,
        },
      },
    });

    return challenges.map((c) => ({
      id: c.id,
      refCode: c.refCode,
      slug: c.slug,
      title: c.title,
      description: c.description,
      category: c.category,
      difficulty: c.difficulty,
      type: c.type,
      xpReward: c.xpReward,
      timeLimitMin: c.timeLimitMin,
      maxAttempts: c.maxAttempts,
      isActive: c.isActive,
      orderIndex: c.orderIndex,
      prerequisiteId: c.prerequisiteId,
      prerequisiteSlug: c.prerequisite?.slug ?? null,
      machine: c.machine,
      attachmentUrl: c.attachmentUrl,
      resourceUrl: c.resourceUrl,
      hintCount: c._count.hints,
      userStatus: c.progress[0]?.status ?? null,
      userAttempts: c.progress[0]?.attempts ?? 0,
      userCompletedAt: c.progress[0]?.completedAt ?? null,
      userXpEarned: c.progress[0]?.xpEarned ?? null,
    }));
  },

  /** The active challenges' ids, in the catalogue's order. */
  async findActiveIdsInOrder(): Promise<string[]> {
    const rows = await prisma.challenge.findMany({
      where: { isActive: true },
      orderBy: CATALOGUE_ORDER,
      select: { id: true },
    });
    return rows.map((row) => row.id);
  },

  async findBySlug(slug: string) {
    return prisma.challenge.findFirst({
      where: { slug, isActive: true },
      select: {
        id: true,
        refCode: true,
        slug: true,
        title: true,
        description: true,
        instructions: true,
        category: true,
        difficulty: true,
        type: true,
        xpReward: true,
        timeLimitMin: true,
        maxAttempts: true,
        flag: false, // never expose flag to client
        starterCode: true,
        attachmentUrl: true,
        resourceUrl: true,
        // The files only: the flag in them is a placeholder, the learner's own
        // is written in by the page.
        machine: true,
        prerequisiteId: true,
        prerequisite: { select: { title: true, slug: true } },
        hints: {
          orderBy: { orderIndex: "asc" },
          select: { id: true, orderIndex: true, xpCost: true },
          // content is NOT included - fetched per-hint only when revealed
        },
        orderIndex: true,
        _count: { select: { progress: { where: { status: "COMPLETED" } } } },
      },
    });
  },

  async findByIdForAdmin(id: string) {
    return prisma.challenge.findUnique({
      where: { id },
      select: {
        id: true,
        refCode: true,
        slug: true,
        title: true,
        description: true,
        instructions: true,
        category: true,
        difficulty: true,
        type: true,
        xpReward: true,
        timeLimitMin: true,
        maxAttempts: true,
        flag: true, // admin can see flag
        starterCode: true,
        attachmentUrl: true,
        resourceUrl: true,
        isActive: true,
        orderIndex: true,
        prerequisiteId: true,
        hints: {
          orderBy: { orderIndex: "asc" },
          select: { id: true, orderIndex: true, content: true, xpCost: true },
        },
        _count: { select: { progress: { where: { status: "COMPLETED" } } } },
      },
    });
  },

  async getRevealedHintIds(userId: string, challengeId: string): Promise<string[]> {
    const reveals = await prisma.challengeHintReveal.findMany({
      where: { userId, hint: { challengeId } },
      select: { hintId: true },
    });
    return reveals.map((r) => r.hintId);
  },

  async revealHint(
    userId: string,
    hintId: string,
  ): Promise<{ content: string; xpCost: number } | null> {
    const hint = await prisma.challengeHint.findUnique({
      where: { id: hintId },
      select: { content: true, xpCost: true },
    });
    if (!hint) return null;

    await prisma.challengeHintReveal.upsert({
      where: { userId_hintId: { userId, hintId } },
      create: { userId, hintId },
      update: {},
    });
    return hint;
  },

  async getUserProgress(userId: string, challengeId: string) {
    return prisma.userChallengeProgress.findUnique({
      where: { userId_challengeId: { userId, challengeId } },
    });
  },

  async startChallenge(userId: string, challengeId: string) {
    return prisma.userChallengeProgress.upsert({
      where: { userId_challengeId: { userId, challengeId } },
      create: { userId, challengeId, status: "IN_PROGRESS", attempts: 1 },
      update: { attempts: { increment: 1 } },
    });
  },

  async completeChallenge(userId: string, challengeId: string) {
    return prisma.userChallengeProgress.upsert({
      where: { userId_challengeId: { userId, challengeId } },
      create: {
        userId,
        challengeId,
        status: "COMPLETED",
        attempts: 1,
        completedAt: new Date(),
      },
      update: {
        status: "COMPLETED",
        completedAt: new Date(),
        attempts: { increment: 1 },
      },
    });
  },

  async countCompleted(userId: string): Promise<number> {
    return prisma.userChallengeProgress.count({
      where: { userId, status: "COMPLETED" },
    });
  },

  async getRevealedHintsWithContent(
    userId: string,
    challengeId: string,
  ): Promise<{ hintId: string; content: string }[]> {
    const reveals = await prisma.challengeHintReveal.findMany({
      where: { userId, hint: { challengeId } },
      select: { hintId: true, hint: { select: { content: true } } },
    });
    return reveals.map((r) => ({ hintId: r.hintId, content: r.hint.content }));
  },

  async findAdjacentChallenges(
    currentId: string,
    currentOrderIndex: number,
  ): Promise<{
    prev: { slug: string; title: string } | null;
    next: { slug: string; title: string } | null;
  }> {
    const [prev, next] = await Promise.all([
      prisma.challenge.findFirst({
        where: { isActive: true, orderIndex: { lt: currentOrderIndex }, id: { not: currentId } },
        orderBy: { orderIndex: "desc" },
        select: { slug: true, title: true },
      }),
      prisma.challenge.findFirst({
        where: { isActive: true, orderIndex: { gt: currentOrderIndex }, id: { not: currentId } },
        orderBy: { orderIndex: "asc" },
        select: { slug: true, title: true },
      }),
    ]);
    return { prev: prev ?? null, next: next ?? null };
  },

  async getFirstBlood(challengeId: string): Promise<{ displayName: string } | null> {
    const first = await prisma.userChallengeProgress.findFirst({
      where: { challengeId, status: "COMPLETED" },
      orderBy: { completedAt: "asc" },
      select: { user: { select: { displayName: true } } },
    });
    return first ? { displayName: first.user.displayName } : null;
  },

  /** Every challenge the account started, for its GDPR export (rgpd/build-export.ts). */
  async exportProgressFor(userId: string) {
    return prisma.userChallengeProgress.findMany({
      where: { userId },
      select: {
        status: true,
        attempts: true,
        startedAt: true,
        completedAt: true,
        challenge: { select: { title: true, slug: true } },
      },
    });
  },

  /** Every hint the account revealed, for its GDPR export (rgpd/build-export.ts). */
  async exportHintRevealsFor(userId: string) {
    return prisma.challengeHintReveal.findMany({
      where: { userId },
      select: { hintId: true, revealedAt: true },
    });
  },

  /** Every challenge, as the console lists them, with how many solved each. */
  async findAllForConsole() {
    return prisma.challenge.findMany({
      orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        refCode: true,
        slug: true,
        title: true,
        category: true,
        difficulty: true,
        type: true,
        xpReward: true,
        maxAttempts: true,
        isActive: true,
        _count: { select: { progress: { where: { status: "COMPLETED" } } } },
      },
    });
  },

  /** The active challenges another may name as its prerequisite. */
  async findActiveOptions() {
    return prisma.challenge.findMany({
      where: { isActive: true },
      orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
      select: { id: true, refCode: true, title: true },
    });
  },

  /** One challenge as its edit form reads it, flag and hints included: the console only. */
  async findForEdit(id: string) {
    return prisma.challenge.findUnique({
      where: { id },
      select: {
        id: true,
        refCode: true,
        slug: true,
        title: true,
        description: true,
        instructions: true,
        category: true,
        difficulty: true,
        type: true,
        xpReward: true,
        timeLimitMin: true,
        maxAttempts: true,
        flag: true,
        machine: true,
        isActive: true,
        orderIndex: true,
        prerequisiteId: true,
        attachmentUrl: true,
        resourceUrl: true,
        starterCode: true,
        hints: {
          orderBy: { orderIndex: "asc" },
          select: { id: true, orderIndex: true, content: true, xpCost: true },
        },
        _count: { select: { progress: { where: { status: "COMPLETED" } } } },
      },
    });
  },

  /** Creates a challenge and writes its audit log entry in one transaction. */
  async createWithAudit(
    data: Prisma.ChallengeUncheckedCreateInput,
    actorId: string,
    auditMetadata: Prisma.InputJsonObject,
  ): Promise<{ id: string }> {
    return prisma.$transaction(async (tx) => {
      const created = await tx.challenge.create({
        data,
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: AUDIT_ACTION.challenge.create,
          targetType: "Challenge",
          targetId: created.id,
          metadata: auditMetadata,
        },
      });
      return created;
    });
  },

  /** Updates a challenge and records which fields changed in the same transaction. */
  async updateWithAudit(
    id: string,
    data: Prisma.ChallengeUncheckedUpdateInput,
    selectBefore: Prisma.ChallengeSelect,
    computeChanged: (before: Record<string, unknown>) => string[],
    actorId: string,
  ): Promise<"missing" | "updated"> {
    return prisma.$transaction(async (tx) => {
      const before = await tx.challenge.findUnique({ where: { id }, select: selectBefore });
      if (!before) return "missing" as const;
      await tx.challenge.update({ where: { id }, data });
      await tx.auditLog.create({
        data: {
          actorId,
          action: AUDIT_ACTION.challenge.update,
          targetType: "Challenge",
          targetId: id,
          metadata: { changed: computeChanged(before as Record<string, unknown>) },
        },
      });
      return "updated" as const;
    });
  },

  /** Sets a challenge's active flag and records the audit row atomically. */
  async setActiveWithAudit(id: string, isActive: boolean, actorId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.challenge.update({ where: { id }, data: { isActive } });
      await tx.auditLog.create({
        data: {
          actorId,
          action: AUDIT_ACTION.challenge.activeUpdate,
          targetType: "Challenge",
          targetId: id,
          metadata: { isActive },
        },
      });
    });
  },

  /** Reads challenge identity and user-progress count before deletion. */
  async findForDeleteCheck(
    id: string,
  ): Promise<{ refCode: string; title: string; progressCount: number } | null> {
    const existing = await prisma.challenge.findUnique({
      where: { id },
      select: { refCode: true, title: true },
    });
    if (!existing) return null;
    const progressCount = await prisma.userChallengeProgress.count({ where: { challengeId: id } });
    return { ...existing, progressCount };
  },

  /** Deletes a challenge and records its audit row atomically. */
  async deleteWithAudit(
    id: string,
    meta: { refCode: string; title: string },
    actorId: string,
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.challenge.delete({ where: { id } });
      await tx.auditLog.create({
        data: {
          actorId,
          action: AUDIT_ACTION.challenge.delete,
          targetType: "Challenge",
          targetId: id,
          metadata: { refCode: meta.refCode, title: meta.title },
        },
      });
    });
  },

  /** Creates a hint on a challenge and writes its audit row atomically. */
  async createHintWithAudit(
    challengeId: string,
    data: { content: string; xpCost: number; orderIndex: number },
    actorId: string,
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const hint = await tx.challengeHint.create({
        data: { challengeId, ...data },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: AUDIT_ACTION.challenge.hintCreate,
          targetType: "Challenge",
          targetId: challengeId,
          metadata: { hintId: hint.id, xpCost: data.xpCost },
        },
      });
    });
  },

  /** Updates a challenge hint and writes its audit row atomically. */
  async updateHintWithAudit(
    hintId: string,
    data: { content: string; xpCost: number },
    actorId: string,
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const hint = await tx.challengeHint.update({
        where: { id: hintId },
        data,
        select: { challengeId: true },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: AUDIT_ACTION.challenge.hintUpdate,
          targetType: "Challenge",
          targetId: hint.challengeId,
          metadata: { hintId, xpCost: data.xpCost },
        },
      });
    });
  },

  /** Deletes a challenge hint and writes its audit row atomically. */
  async deleteHintWithAudit(hintId: string, actorId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const hint = await tx.challengeHint.delete({
        where: { id: hintId },
        select: { challengeId: true },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: AUDIT_ACTION.challenge.hintDelete,
          targetType: "Challenge",
          targetId: hint.challengeId,
          metadata: { hintId },
        },
      });
    });
  },

  /** Reads challenge fields needed to validate tournament eligibility. */
  async findForTournamentValidation(ids: string[]) {
    return prisma.challenge.findMany({
      where: { id: { in: ids } },
      select: { title: true, type: true, flag: true, machine: true },
    });
  },

  /** Flag-based challenges offered in tournament composition forms. */
  async findTournamentOptions() {
    return prisma.challenge.findMany({
      where: { type: { in: ["CTF", "SCRIPT"] } },
      orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        title: true,
        refCode: true,
        type: true,
        difficulty: true,
        isActive: true,
      },
    });
  },
};
