import { randomUUID } from "node:crypto";
import { trimHyphens } from "@cyberlearn/lib/slug";
import { prisma } from "../../prisma.js";

export const classContentMethods = {
  /** The work set for these classes, soonest deadline first. */
  async listAssignments(classIds: string[]) {
    if (classIds.length === 0) return [];
    return prisma.classAssignment.findMany({
      where: { classId: { in: classIds } },
      // Nulls last: an assignment with no deadline is not overdue and not
      // urgent, so it belongs under the ones that are.
      orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      select: {
        id: true,
        classId: true,
        lessonId: true,
        instructions: true,
        dueAt: true,
        createdAt: true,
        lesson: {
          select: {
            id: true,
            slug: true,
            title: true,
            category: true,
            difficulty: true,
            estimatedMinutes: true,
          },
        },
        assignedBy: { select: { displayName: true, username: true } },
      },
    });
  },

  /**
   * Sets a lesson for a class, or moves the deadline of one already set.
   *
   * Upsert rather than insert: a teacher re-assigning a lesson is changing the
   * date, and a second row for the same lesson would show the class the same
   * work twice with two different deadlines. Returns whether it was new, so the
   * caller can tell the class about work they have not seen before and stay
   * quiet about a date being moved by a day.
   */
  async assignLesson(input: {
    classId: string;
    lessonId: string;
    assignedById: string;
    dueAt: Date | null;
    instructions: string | null;
  }): Promise<{ created: boolean }> {
    const existing = await prisma.classAssignment.findUnique({
      where: { classId_lessonId: { classId: input.classId, lessonId: input.lessonId } },
      select: { id: true },
    });

    await prisma.classAssignment.upsert({
      where: { classId_lessonId: { classId: input.classId, lessonId: input.lessonId } },
      create: input,
      update: {
        dueAt: input.dueAt,
        instructions: input.instructions,
        assignedById: input.assignedById,
      },
    });
    return { created: existing === null };
  },

  async unassignLesson(classId: string, lessonId: string): Promise<void> {
    await prisma.classAssignment.deleteMany({ where: { classId, lessonId } });
  },

  /**
   * Which of these people have finished which of these lessons.
   *
   * One query for the whole page rather than one per assignment. Completion is
   * read from UserLessonProgress and not stored on the assignment: a second
   * record of the same fact is a second answer free to disagree with the first,
   * and a student who finished a lesson before it was ever set has done it.
   */
  async findCompletions(userIds: string[], lessonIds: string[]): Promise<Set<string>> {
    if (userIds.length === 0 || lessonIds.length === 0) return new Set();
    const rows = await prisma.userLessonProgress.findMany({
      where: { status: "COMPLETED", userId: { in: userIds }, lessonId: { in: lessonIds } },
      select: { userId: true, lessonId: true },
    });
    return new Set(rows.map((r) => `${r.userId}:${r.lessonId}`));
  },

  // ─── Resources (corrigés and other material) ──────────────────────────────

  /**
   * What a teacher has prepared for these classes - released or not.
   *
   * A corrigé they cannot re-read before handing it out is a corrigé they
   * cannot check, so nothing is filtered here. The student-facing read is a
   * different method on purpose: two callers with two rules, rather than one
   * with a flag that can be passed the wrong way round.
   */
  async listResourcesForTeacher(classIds: string[]) {
    if (classIds.length === 0) return [];
    return prisma.classResource.findMany({
      where: { classId: { in: classIds } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        classId: true,
        assignmentId: true,
        title: true,
        body: true,
        url: true,
        releasedAt: true,
        afterCompletion: true,
        // Taken down by the moderation: still the teacher's to read, and
        // marked as out of the students' sight rather than silently missing.
        isHidden: true,
        createdAt: true,
        assignment: { select: { lessonId: true, lesson: { select: { title: true } } } },
      },
    });
  },

  /**
   * What a student may actually read, with both conditions applied.
   *
   * The date is a where clause; "only once they have done it" cannot be, since
   * it depends on a row in another table per resource. It is resolved here
   * against one completion lookup for the whole page rather than a query per
   * resource - and it is resolved in one place, so no caller can forget the
   * half of the rule that is harder to express.
   */
  async listResourcesForStudent(userId: string, classIds: string[]) {
    if (classIds.length === 0) return [];

    const rows = await prisma.classResource.findMany({
      where: {
        classId: { in: classIds },
        // A resource the moderation took down is out of the students' sight,
        // as the policy on the table has it for the Data API.
        isHidden: false,
        OR: [{ releasedAt: null }, { releasedAt: { lte: new Date() } }],
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        classId: true,
        assignmentId: true,
        title: true,
        body: true,
        url: true,
        createdAt: true,
        afterCompletion: true,
        assignment: { select: { lessonId: true, lesson: { select: { title: true } } } },
      },
    });

    // afterCompletion is the reason this is not a single query: it depends on a
    // row in another table, per resource. One lookup for the whole page.
    const gated = rows.filter((r) => r.afterCompletion && r.assignment !== null);
    const done = new Set<string>();
    if (gated.length > 0) {
      const completed = await prisma.userLessonProgress.findMany({
        where: {
          userId,
          status: "COMPLETED",
          lessonId: { in: gated.map((r) => r.assignment?.lessonId ?? "") },
        },
        select: { lessonId: true },
      });
      for (const c of completed) done.add(c.lessonId);
    }

    // Mapped explicitly rather than spread: afterCompletion is a rule the
    // student side has already applied, and sending it on would invite a caller
    // to apply it a second time or to show it.
    return rows
      .filter((r) => !r.afterCompletion || r.assignment === null || done.has(r.assignment.lessonId))
      .map((r) => ({
        id: r.id,
        classId: r.classId,
        assignmentId: r.assignmentId,
        title: r.title,
        body: r.body,
        url: r.url,
        createdAt: r.createdAt,
        assignment: r.assignment,
      }));
  },

  async createResource(input: {
    classId: string;
    assignmentId: string | null;
    title: string;
    body: string | null;
    url: string | null;
    releasedAt: Date | null;
    afterCompletion: boolean;
    createdById: string;
  }): Promise<{ id: string }> {
    return prisma.classResource.create({ data: input, select: { id: true } });
  },

  async deleteResource(resourceId: string): Promise<void> {
    await prisma.classResource.deleteMany({ where: { id: resourceId } });
  },

  /** The class a resource belongs to, so the caller can authorise against it. */
  async findResourceClass(resourceId: string): Promise<string | null> {
    const row = await prisma.classResource.findUnique({
      where: { id: resourceId },
      select: { classId: true },
    });
    return row?.classId ?? null;
  },

  // ─── Lessons a teacher wrote for their classes ────────────────────────────

  /** The CLASS lessons shown to these classes, newest first. */
  async listClassLessons(classIds: string[]) {
    if (classIds.length === 0) return [];
    const rows = await prisma.lessonClass.findMany({
      where: { classId: { in: classIds } },
      orderBy: { linkedAt: "desc" },
      select: {
        classId: true,
        lesson: {
          select: {
            id: true,
            slug: true,
            title: true,
            description: true,
            category: true,
            difficulty: true,
            estimatedMinutes: true,
            xpReward: true,
            // The id alone, not a join on the author: the class already knows
            // who its teachers are, and the caller compares this against them.
            authorId: true,
            createdAt: true,
          },
        },
      },
    });
    return rows.map((r) => ({ classId: r.classId, ...r.lesson }));
  },

  /**
   * Writes a lesson for one class.
   *
   * It is an ordinary Lesson row with audience CLASS, not a parallel kind of
   * content. Everything the platform already does to a lesson - progress, XP,
   * the review schedule, being assigned with a deadline - then works on it
   * without a line of new code, and the only thing that differs is who may see
   * it. A second content type would have needed all of that written again, and
   * would have got some of it wrong.
   *
   * refCode and slug are generated rather than asked for: they are a
   * cataloguing convention, and a teacher writing a lesson for their class is
   * not filing it in the catalogue.
   */
  async createClassLesson(input: {
    classId: string;
    authorId: string;
    title: string;
    description: string;
    category: "DEV" | "CYBERSEC" | "NETWORK";
    difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT";
    estimatedMinutes: number;
    xpReward: number;
    contentMdx: string;
  }): Promise<{ id: string; slug: string }> {
    const { classId, ...lesson } = input;
    // CL-CLS marks the origin at a glance in the admin list and cannot collide
    // with the CL-LSN-000-V00 series the catalogue uses.
    const token = randomUUID().slice(0, 8);
    const lessonSlug = lesson.title
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/gu, "")
      .replace(/[^a-z0-9]+/gu, "-");
    const slugBase = trimHyphens(lessonSlug).slice(0, 60);

    const created = await prisma.lesson.create({
      data: {
        ...lesson,
        refCode: `CL-CLS-${token}-V01`,
        // The token keeps it unique without asking the teacher to care: two
        // classes may both have a "Révisions du chapitre 3".
        slug: `${slugBase === "" ? "lecon" : slugBase}-${token}`,
        audience: "CLASS",
        // Published immediately: a draft would be a lesson the class cannot
        // open, and the teacher has no console to publish it from later.
        status: "PUBLISHED",
        publishedAt: new Date(),
        classLinks: { create: { classId } },
      },
      select: { id: true, slug: true },
    });
    return created;
  },

  /**
   * One class lesson, with everything its editor needs to reopen it.
   *
   * Scoped to audience CLASS like every other read here, so a catalogue lesson
   * cannot be loaded into the teacher's editor by guessing an id. Whether this
   * teacher may edit it is a separate question, asked by canEditClassLesson.
   */
  async findClassLessonForEdit(lessonId: string) {
    return prisma.lesson.findFirst({
      where: { id: lessonId, audience: "CLASS" },
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        difficulty: true,
        estimatedMinutes: true,
        xpReward: true,
        contentMdx: true,
        classLinks: { select: { class: { select: { id: true, name: true } } }, take: 1 },
      },
    });
  },

  async updateClassLesson(
    lessonId: string,
    data: {
      title?: string;
      description?: string;
      category?: "DEV" | "CYBERSEC" | "NETWORK";
      difficulty?: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT";
      estimatedMinutes?: number;
      xpReward?: number;
      contentMdx?: string;
    },
  ): Promise<void> {
    await prisma.lesson.updateMany({ where: { id: lessonId, audience: "CLASS" }, data });
  },

  /**
   * Whether this account may edit or delete this class lesson.
   *
   * Its author, or a teacher of a class it is shown to. Co-teachers of the same
   * class share the material, and a teacher who leaves should not take the term
   * with them.
   */
  async canEditClassLesson(userId: string, lessonId: string): Promise<boolean> {
    const lesson = await prisma.lesson.findFirst({
      where: {
        id: lessonId,
        audience: "CLASS",
        OR: [
          { authorId: userId },
          { classLinks: { some: { class: { teachers: { some: { teacherId: userId } } } } } },
        ],
      },
      select: { id: true },
    });
    if (lesson !== null) return true;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    return user?.role === "ADMIN";
  },

  /**
   * Deletes a class lesson outright.
   *
   * Archiving it would leave a lesson nobody can reach in a catalogue nobody
   * can see it in. What is lost with it is the progress rows that hang off it,
   * which is correct: they measure work on material that no longer exists.
   * Refuses anything that is not a CLASS lesson, so a stray id cannot take a
   * catalogue lesson with it.
   */
  async deleteClassLesson(lessonId: string): Promise<void> {
    await prisma.lesson.deleteMany({ where: { id: lessonId, audience: "CLASS" } });
  },

  // ─── Paths a teacher builds for their classes ─────────────────────────────
  // The same rules as the class lessons above, for the same reasons. A path is
  // an ordered set of lessons, so what differs is that the order is the point:
  // the lesson list is replaced wholesale on save rather than patched, because
  // a path with a gap in its positions is a path the reader cannot walk.

  /** The paths these classes have of their own, with how many lessons each holds. */
  async listClassPaths(classIds: string[]) {
    if (classIds.length === 0) return [];
    const rows = await prisma.pathClass.findMany({
      where: { classId: { in: classIds } },
      orderBy: { path: { createdAt: "desc" } },
      select: {
        classId: true,
        path: {
          select: {
            id: true,
            slug: true,
            title: true,
            description: true,
            category: true,
            difficulty: true,
            estimatedHours: true,
            authorId: true,
            createdAt: true,
            _count: { select: { lessons: true } },
          },
        },
      },
    });
    return rows.map((r) => ({
      classId: r.classId,
      ...r.path,
      lessonCount: r.path._count.lessons,
    }));
  },

  /**
   * Builds a path for one class, from lessons given in order.
   *
   * refCode marks the origin at a glance in the admin list, and cannot collide
   * with the CL-PATH-000-V00 series the catalogue uses. Published immediately,
   * like a class lesson: a draft would be a path the class cannot open, and the
   * teacher has no console to publish it from later.
   */
  async createClassPath(input: {
    classId: string;
    authorId: string;
    title: string;
    description: string;
    category: "DEV" | "CYBERSEC" | "NETWORK";
    difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT";
    estimatedHours: number;
    lessonIds: string[];
  }): Promise<{ id: string; slug: string }> {
    const { classId, lessonIds, ...path } = input;
    const token = randomUUID().slice(0, 8);
    const pathSlug = path.title
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/gu, "")
      .replace(/[^a-z0-9]+/gu, "-");
    const slugBase = trimHyphens(pathSlug).slice(0, 60);

    return prisma.path.create({
      data: {
        ...path,
        refCode: `CL-CPATH-${token}-V01`,
        slug: `${slugBase === "" ? "parcours" : slugBase}-${token}`,
        audience: "CLASS",
        status: "PUBLISHED",
        publishedAt: new Date(),
        classLinks: { create: { classId } },
        lessons: {
          create: lessonIds.map((lessonId, i) => ({ lessonId, position: i + 1 })),
        },
      },
      select: { id: true, slug: true },
    });
  },

  /**
   * Rewrites a class path, lessons included.
   *
   * The lessons are deleted and recreated rather than diffed: positions are
   * unique per path, so moving one lesson up means moving every lesson below it
   * too, and a patch that does it row by row collides with itself halfway
   * through. In one transaction, so a failed save leaves the old order intact
   * rather than half of each.
   */
  async updateClassPath(
    pathId: string,
    data: {
      title: string;
      description: string;
      category: "DEV" | "CYBERSEC" | "NETWORK";
      difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT";
      estimatedHours: number;
      lessonIds: string[];
    },
  ): Promise<void> {
    const { lessonIds, ...fields } = data;
    await prisma.$transaction(async (tx) => {
      const updated = await tx.path.updateMany({
        where: { id: pathId, audience: "CLASS" },
        data: fields,
      });
      // A stray id must not be able to reorder a catalogue path, which is why
      // the lesson rewrite below only runs when the guarded update matched.
      if (updated.count === 0) return;
      await tx.pathLesson.deleteMany({ where: { pathId } });
      await tx.pathLesson.createMany({
        data: lessonIds.map((lessonId, i) => ({ pathId, lessonId, position: i + 1 })),
      });
    });
  },

  /**
   * Whether this account may edit or delete this class path.
   *
   * Its author, or a teacher of a class it is shown to - the same rule as a
   * class lesson, so co-teachers share what they build and a teacher who leaves
   * does not take the term with them.
   */
  async canEditClassPath(userId: string, pathId: string): Promise<boolean> {
    const path = await prisma.path.findFirst({
      where: {
        id: pathId,
        audience: "CLASS",
        OR: [
          { authorId: userId },
          { classLinks: { some: { class: { teachers: { some: { teacherId: userId } } } } } },
        ],
      },
      select: { id: true },
    });
    if (path !== null) return true;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    return user?.role === "ADMIN";
  },

  /** One class path with its ordered lessons, for reopening it in the builder. */
  async findClassPathForEdit(pathId: string) {
    return prisma.path.findFirst({
      where: { id: pathId, audience: "CLASS" },
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        difficulty: true,
        estimatedHours: true,
        lessons: {
          orderBy: { position: "asc" },
          select: { lessonId: true, position: true },
        },
        classLinks: { select: { class: { select: { id: true, name: true } } }, take: 1 },
      },
    });
  },

  /**
   * Deletes a class path outright.
   *
   * The lessons in it survive: a path is an ordering over material that exists
   * on its own, and removing the ordering must not remove the material or the
   * progress anyone made on it. Refuses anything that is not a CLASS path.
   */
  async deleteClassPath(pathId: string): Promise<void> {
    await prisma.path.deleteMany({ where: { id: pathId, audience: "CLASS" } });
  },

  /** Verifies that an assignment belongs to the specified class. */
  async ownsAssignment(classId: string, assignmentId: string): Promise<boolean> {
    const count = await prisma.classAssignment.count({
      where: { id: assignmentId, classId },
    });
    return count > 0;
  },
};
