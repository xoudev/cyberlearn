import { prisma } from "../../prisma.js";

/**
 * What "a live class" means, in one place.
 *
 * Three levels can each retire a class and they all count: archiving a school
 * puts away its intakes, archiving an intake puts away its classes. Spelling
 * the condition out at each call site is what let them disagree - the sidebar
 * once counted archived classes and showed a door to a 404, and
 * findMembersVisibleTo read only the class's own flag, so it still served the
 * roster of a class whose whole intake had been put away.
 *
 * Exported for the few pages and console actions that still ask Prisma for a
 * class themselves; the sidebar's count is hasLiveClass, here.
 */
export const LIVE_CLASS_FILTER = {
  archivedAt: null,
  promotion: { archivedAt: null, establishment: { archivedAt: null } },
} as const;

export const classStructureMethods = {
  // Callers below are reached only from the admin app, which gates on
  // role === "ADMIN" plus a completed TOTP challenge.

  /** The establishment / promotion tree, for composing and for pickers. */
  async listHierarchy() {
    return prisma.establishment.findMany({
      where: { archivedAt: null },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        promotions: {
          where: { archivedAt: null },
          orderBy: [{ startYear: "desc" }, { name: "asc" }],
          select: {
            id: true,
            name: true,
            slug: true,
            startYear: true,
            _count: { select: { classes: true } },
          },
        },
      },
    });
  },

  /**
   * The same tree as listHierarchy, archived rows included.
   *
   * listHierarchy feeds the pickers, where an archived school must not be
   * offered. This one feeds the screen that edits and un-archives them, which
   * cannot show what it is meant to bring back if it filters it out. Two
   * readers, two rules - the difference is the whole reason both exist.
   */
  async listStructure() {
    return prisma.establishment.findMany({
      orderBy: [{ archivedAt: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        archivedAt: true,
        promotions: {
          orderBy: [{ archivedAt: "asc" }, { startYear: "desc" }, { name: "asc" }],
          select: {
            id: true,
            name: true,
            slug: true,
            startYear: true,
            archivedAt: true,
            _count: { select: { classes: true } },
          },
        },
      },
    });
  },

  async listAll() {
    return prisma.class.findMany({
      orderBy: [
        { archivedAt: "asc" },
        { promotion: { establishment: { name: "asc" } } },
        { promotion: { startYear: "desc" } },
        { name: "asc" },
      ],
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        archivedAt: true,
        createdAt: true,
        teachers: {
          orderBy: { assignedAt: "asc" },
          select: { subject: true, teacher: { select: { id: true, displayName: true } } },
        },
        promotion: {
          select: {
            id: true,
            name: true,
            startYear: true,
            establishment: { select: { id: true, name: true } },
          },
        },
        _count: { select: { members: true } },
      },
    });
  },

  /**
   * The live classes, by school then name, with what a picker prints beside
   * each and how many members it has.
   */
  async listLiveOptions(): Promise<
    {
      id: string;
      name: string;
      promotion: string;
      school: string;
      members: number;
    }[]
  > {
    const rows = await prisma.class.findMany({
      where: LIVE_CLASS_FILTER,
      orderBy: [{ promotion: { establishment: { name: "asc" } } }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        promotion: { select: { name: true, establishment: { select: { name: true } } } },
        _count: { select: { members: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      promotion: row.promotion.name,
      school: row.promotion.establishment.name,
      members: row._count.members,
    }));
  },

  async findById(classId: string) {
    return prisma.class.findUnique({
      where: { id: classId },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        archivedAt: true,
        teachers: {
          orderBy: { assignedAt: "asc" },
          select: {
            subject: true,
            // avatarUrl: the console's roster shows each person's picture.
            teacher: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
          },
        },
        promotion: {
          select: {
            id: true,
            name: true,
            establishment: { select: { id: true, name: true } },
          },
        },
        members: {
          orderBy: { joinedAt: "asc" },
          select: {
            joinedAt: true,
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                email: true,
                role: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });
  },

  async create(input: {
    promotionId: string;
    name: string;
    slug: string;
    description: string | null;
  }) {
    return prisma.class.create({
      data: input,
      select: { id: true, name: true, slug: true },
    });
  },

  async update(
    classId: string,
    data: { name?: string; slug?: string; description?: string | null },
  ) {
    await prisma.class.update({ where: { id: classId }, data });
  },

  /** Archive rather than delete: a class carries who was in it, which is history. */
  async setArchived(classId: string, archived: boolean) {
    await prisma.class.update({
      where: { id: classId },
      data: { archivedAt: archived ? new Date() : null },
    });
  },

  async updateEstablishment(
    establishmentId: string,
    data: { name?: string; slug?: string; city?: string | null },
  ) {
    await prisma.establishment.update({ where: { id: establishmentId }, data });
  },

  /**
   * Archiving a school reaches its classes without touching a row of theirs.
   *
   * The intakes and classes underneath keep their own archivedAt, so bringing
   * the school back brings back exactly what was live when it went away -
   * a cascade of writes would have flattened that and could not be undone.
   * LIVE_CLASS_FILTER is what makes the reach work, by reading all three flags.
   */
  async setEstablishmentArchived(establishmentId: string, archived: boolean) {
    await prisma.establishment.update({
      where: { id: establishmentId },
      data: { archivedAt: archived ? new Date() : null },
    });
  },

  async updatePromotion(
    promotionId: string,
    data: { name?: string; slug?: string; startYear?: number | null },
  ) {
    await prisma.promotion.update({ where: { id: promotionId }, data });
  },

  async setPromotionArchived(promotionId: string, archived: boolean) {
    await prisma.promotion.update({
      where: { id: promotionId },
      data: { archivedAt: archived ? new Date() : null },
    });
  },

  /**
   * The name of a class that is not archived, for a caption. The roster read
   * would answer this too, but it fetches every member to do it, and an
   * archived class has to fall away here as it does everywhere else.
   */
  async findLiveName(classId: string) {
    return prisma.class.findFirst({
      where: { id: classId, ...LIVE_CLASS_FILTER },
      select: { name: true },
    });
  },

  /** Name of a class by id, regardless of archive state (used for notices). */
  async findNameById(classId: string): Promise<string | null> {
    const row = await prisma.class.findUnique({
      where: { id: classId },
      select: { name: true },
    });
    return row?.name ?? null;
  },

  /** Creates a new school establishment. */
  async createEstablishment(data: { name: string; slug: string; city: string | null }) {
    return prisma.establishment.create({ data, select: { id: true } });
  },

  /** Creates a new promotion under an establishment. */
  async createPromotion(data: {
    establishmentId: string;
    name: string;
    slug: string;
    startYear: number | null;
  }) {
    return prisma.promotion.create({ data, select: { id: true } });
  },

  /** Counts how many of the given class IDs are currently live (not archived). */
  async countLiveByIds(classIds: string[]): Promise<number> {
    return prisma.class.count({
      where: { id: { in: classIds }, ...LIVE_CLASS_FILTER },
    });
  },

  /** Live classes ordered by establishment and name, for tournament pickers. */
  async findLiveOptions() {
    return prisma.class.findMany({
      where: LIVE_CLASS_FILTER,
      orderBy: [{ promotion: { establishment: { name: "asc" } } }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        promotion: { select: { name: true, establishment: { select: { name: true } } } },
      },
    });
  },

  /** Class metadata and assigned teachers for enrolment/invitation notices. */
  async findNoticeContext(classId: string) {
    return prisma.class.findUnique({
      where: { id: classId },
      select: {
        name: true,
        promotion: {
          select: { name: true, establishment: { select: { name: true } } },
        },
        teachers: {
          orderBy: { assignedAt: "asc" },
          select: { teacher: { select: { displayName: true, username: true } } },
        },
      },
    });
  },
};
