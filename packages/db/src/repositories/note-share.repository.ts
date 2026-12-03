import { concernsAPerson, labelRules, type FindingRule } from "@cyberlearn/lib";
import type { Category } from "@prisma/client";
import { noteDisplayTitle } from "@cyberlearn/lib/notes/workspace";
import { prisma } from "../prisma.js";
import { friendshipRepository } from "./friendship.repository.js";
import { UNACTIONED_SURFACE, moderationRepository } from "./moderation.repository.js";

import { logger, errorMessage } from "@cyberlearn/lib/logger";

/**
 * Handing a note to someone, and what stands between the two.
 *
 * Sharing is deliberately not "with anyone on the platform". It reaches two
 * groups of people, and both are ones the author is already tied to: the
 * members of their live classes, and the people they have accepted as friends.
 * Nobody else can be named, which is also what makes the rest of item 9 mean
 * anything: the teacher who gets told about a refused share is the teacher of
 * the class the author is in.
 *
 * A friendship is a two-sided agreement - one side asked, the other said yes -
 * so it is a fair thing to hang a permission off. A pending request grants
 * nothing; somebody who has only asked is a stranger until they are answered.
 *
 * The screen and the alert live here rather than in the server action because
 * they are not presentation. A second caller - an API route, a mobile client,
 * a later import - must not be able to share a note without going past them,
 * and the only way to guarantee that is for the write and the screen to be the
 * same function.
 */

/** Someone a note can be handed to. */
export interface ShareCandidate {
  id: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  /** Why they are reachable, so the picker can say so. */
  kind: "PEER" | "TEACHER" | "FRIEND";
  /**
   * The heading they sit under. The key is the class's id rather than its
   * name: two establishments both calling a class "3A" are two classes, and
   * grouping by the label would put their members under one heading.
   */
  groupId: string;
  /** What that heading reads: the class name, or "Amis". */
  groupLabel: string;
}

/**
 * Where friends are listed. A class id is a uuid, so this cannot collide with
 * one however a class is named.
 */
const FRIENDS_GROUP = { groupId: "friends", groupLabel: "Amis" } as const;

export interface ShareRecipient {
  id: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  sharedAt: Date;
}

/** A note somebody else wrote and handed over. */
export interface IncomingNote {
  id: string;
  content: string;
  wordCount: number;
  updatedAt: Date;
  sharedAt: Date;
  /** The note's title as its author sees it (its lesson's when it has none). */
  title: string;
  /** The note's lesson, when it is on one. */
  lessonSlug: string | null;
  lessonTitle: string | null;
  lessonCategory: Category | null;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
}

export type ShareResult =
  /** Went out. `shared` counts the people newly given the note. */
  | { ok: true; shared: number; alreadyShared: number; refused: string[] }
  /** The screen refused it; nothing was written and the teachers were told. */
  | {
      ok: false;
      reason: "BLOCKED";
      teachersNotified: number;
      rules: FindingRule[];
      /** The recorded decision, so the caller can tell the author about it. */
      eventId: string | null;
    }
  | { ok: false; reason: "NOT_FOUND" }
  | { ok: false; reason: "EMPTY" }
  | { ok: false; reason: "NO_RECIPIENT" };

const PERSON = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
} as const;

/**
 * A class that still counts. Archiving a class - or the promotion it sits in -
 * is how a year is put away, and the people in a retired class are no longer
 * classmates for anything, including this.
 */
const LIVE_CLASS = { archivedAt: null, promotion: { archivedAt: null } } as const;

function personName(p: { displayName: string; username: string | null }): string {
  return p.displayName.trim() !== "" ? p.displayName : (p.username ?? "Un élève");
}

export const noteShareRepository = {
  /**
   * Everyone the author may hand a note to: the other members of their live
   * classes, the teachers who follow them, and their friends.
   *
   * The picker and the guard in share() read this same function on purpose. A
   * list built by one query and a check written from another is exactly how
   * "you can only share with people you know" ends up true of the interface
   * and false of the server.
   */
  async audienceFor(authorId: string): Promise<ShareCandidate[]> {
    const [classes, friends, blocks] = await Promise.all([
      prisma.class.findMany({
        where: {
          ...LIVE_CLASS,
          OR: [
            { members: { some: { userId: authorId } } },
            { teachers: { some: { teacherId: authorId } } },
          ],
        },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          members: {
            orderBy: { user: { displayName: "asc" } },
            select: { user: { select: PERSON } },
          },
          teachers: { orderBy: { assignedAt: "asc" }, select: { teacher: { select: PERSON } } },
        },
      }),
      // Read through the friendship repository rather than with a query of its
      // own, so "accepted" is decided in one place. A PENDING row is not a
      // friendship and this list does not contain one.
      friendshipRepository.listFriends(authorId),
      prisma.userBlock.findMany({
        where: { OR: [{ blockerId: authorId }, { blockedId: authorId }] },
        select: { blockerId: true, blockedId: true },
      }),
    ]);

    // Exclude self and mutually blocked accounts from the shareable audience.
    const seen = new Set<string>([authorId]);
    for (const b of blocks) {
      seen.add(b.blockerId);
      seen.add(b.blockedId);
    }
    const out: ShareCandidate[] = [];
    for (const klass of classes) {
      for (const t of klass.teachers) {
        if (seen.has(t.teacher.id)) continue;
        seen.add(t.teacher.id);
        out.push({ ...t.teacher, kind: "TEACHER", groupId: klass.id, groupLabel: klass.name });
      }
      for (const m of klass.members) {
        if (seen.has(m.user.id)) continue;
        seen.add(m.user.id);
        out.push({ ...m.user, kind: "PEER", groupId: klass.id, groupLabel: klass.name });
      }
    }

    // Friends last, and only the ones the classes did not already offer. A
    // classmate you are also friends with is one person and gets one row: the
    // class is the more useful thing to say about them here, and two rows for
    // the same name would read as two accounts.
    for (const edge of friends) {
      const person = edge.person;
      if (seen.has(person.id)) continue;
      seen.add(person.id);
      out.push({
        id: person.id,
        username: person.username,
        displayName: person.displayName,
        avatarUrl: person.avatarUrl,
        kind: "FRIEND",
        ...FRIENDS_GROUP,
      });
    }
    return out;
  },

  /**
   * Re-screens a proposed title or body edit when the note currently has active shares.
   * Refuses flagged edits and alerts teachers when the violation targets a person.
   */
  async screenSharedEdit(input: {
    authorId: string;
    noteId: string;
    title?: string;
    content?: string;
  }): Promise<{ ok: true } | { ok: false; rules: string[] }> {
    const shareCount = await prisma.noteShare.count({
      where: { noteId: input.noteId, note: { userId: input.authorId, deletedAt: null } },
    });
    if (shareCount === 0) return { ok: true };

    const note = await prisma.note.findFirst({
      where: { id: input.noteId, userId: input.authorId, deletedAt: null },
      select: {
        id: true,
        title: true,
        content: true,
        lesson: { select: { title: true } },
        user: { select: { displayName: true, username: true } },
      },
    });
    if (!note) return { ok: true };

    const nextTitle = input.title ?? note.title;
    const nextContent = input.content ?? note.content;
    const text = [nextTitle.trim(), nextContent].filter(Boolean).join("\n\n");
    if (text === "") return { ok: true };

    const screen = await moderationRepository.screen({
      text,
      surface: UNACTIONED_SURFACE.noteShare,
      userId: input.authorId,
    });
    if (!screen.flagged) return { ok: true };

    const rules = [...new Set(screen.findings.map((f) => f.rule))];
    if (concernsAPerson(rules)) {
      await alertTeachersOf({
        studentId: input.authorId,
        studentName: personName(note.user),
        noteTitle: noteDisplayTitle(nextTitle, note.lesson?.title),
        noteId: note.id,
        rules,
      });
    }
    return { ok: false, rules };
  },

  /** Who currently holds the note, so the author can see it and take it back. */
  async listRecipients(authorId: string, noteId: string): Promise<ShareRecipient[]> {
    const rows = await prisma.noteShare.findMany({
      where: { noteId, note: { userId: authorId } },
      orderBy: { sharedAt: "desc" },
      select: { sharedAt: true, sharedWith: { select: PERSON } },
    });
    return rows.map((r) => ({ ...r.sharedWith, sharedAt: r.sharedAt }));
  },

  /** The notes other people have handed to this user, most recent first. */
  async listSharedWithMe(userId: string): Promise<IncomingNote[]> {
    const rows = await prisma.noteShare.findMany({
      where: { sharedWithId: userId, note: { deletedAt: null } },
      orderBy: { sharedAt: "desc" },
      select: {
        sharedAt: true,
        note: {
          select: {
            id: true,
            title: true,
            content: true,
            wordCount: true,
            updatedAt: true,
            lesson: { select: { slug: true, title: true, category: true } },
            user: { select: PERSON },
          },
        },
      },
    });
    return rows.map((r) => ({
      id: r.note.id,
      content: r.note.content,
      wordCount: r.note.wordCount,
      updatedAt: r.note.updatedAt,
      sharedAt: r.sharedAt,
      title: noteDisplayTitle(r.note.title, r.note.lesson?.title),
      lessonSlug: r.note.lesson?.slug ?? null,
      lessonTitle: r.note.lesson?.title ?? null,
      lessonCategory: r.note.lesson?.category ?? null,
      authorId: r.note.user.id,
      authorName: personName(r.note.user),
      authorAvatarUrl: r.note.user.avatarUrl,
    }));
  },

  /**
   * Hands a note to people, once it has been read by the screen.
   *
   * On a refusal nothing is written: no share row, no notification to the
   * people it was aimed at. The author's teachers are told instead, which is
   * the whole point of screening this surface rather than letting a note go
   * straight out - a student writing something ugly to their class is a thing
   * the teacher has to know about, and a silent refusal tells nobody.
   *
   * A teacher is told once per refusal, not once per intended recipient.
   */
  async share(input: {
    authorId: string;
    noteId: string;
    recipientIds: string[];
  }): Promise<ShareResult> {
    const note = await prisma.note.findFirst({
      where: { id: input.noteId, userId: input.authorId, deletedAt: null },
      select: {
        id: true,
        title: true,
        content: true,
        lesson: { select: { title: true } },
        user: { select: { displayName: true, username: true } },
      },
    });
    if (!note) return { ok: false, reason: "NOT_FOUND" };
    if (note.content.trim() === "") return { ok: false, reason: "EMPTY" };

    const wanted = new Set(input.recipientIds);
    if (wanted.size === 0) return { ok: false, reason: "NO_RECIPIENT" };

    const audience = await this.audienceFor(input.authorId);
    const allowed = new Set(audience.map((p) => p.id));
    const targets = [...wanted].filter((id) => allowed.has(id));
    const refused = [...wanted].filter((id) => !allowed.has(id));
    if (targets.length === 0) return { ok: false, reason: "NO_RECIPIENT" };

    // Screen both title and body; links are not ordinary in a shared note.
    const screenText = [note.title.trim(), note.content].filter(Boolean).join("\n\n");
    const screen = await moderationRepository.screen({
      text: screenText,
      surface: UNACTIONED_SURFACE.noteShare,
      userId: input.authorId,
    });

    // Refused on anything the screen did not plainly allow, REVIEW included.
    //
    // It used to refuse only on BLOCK, on the reasoning that refusing a maybe
    // costs somebody a share with no way to undo it. What that reasoning
    // missed is that the note is never destroyed: it stays where it was,
    // private and the author's, and they can edit it and share again. The cost
    // of being wrong is a retry. The cost of being right and letting it
    // through is a classmate reading it, which nothing afterwards can undo -
    // the share is the publication, so there is no hidden state to hold and no
    // reviewer decision that could reach it.
    if (screen.flagged) {
      const rules = [...new Set(screen.findings.map((f) => f.rule))];
      // The refusal is unconditional; the alert is not. Refusing costs the
      // author a retry, and telling a teacher costs them their word - so the
      // second happens only when the refusal is about a person.
      const teachersNotified = concernsAPerson(rules)
        ? await alertTeachersOf({
            studentId: input.authorId,
            studentName: personName(note.user),
            noteTitle: noteDisplayTitle(note.title, note.lesson?.title),
            noteId: note.id,
            rules,
          })
        : 0;
      return { ok: false, reason: "BLOCKED", teachersNotified, rules, eventId: screen.eventId };
    }

    // Who already holds it is read before the insert, not inferred from the
    // insert's count afterwards: the new rows all carry the same timestamp, so
    // "the most recent N" cannot tell them apart from one another or from an
    // older share written in the same millisecond.
    const existing = await prisma.noteShare.findMany({
      where: { noteId: note.id, sharedWithId: { in: targets } },
      select: { sharedWithId: true },
    });
    const held = new Set(existing.map((e) => e.sharedWithId));
    const fresh = targets.filter((id) => !held.has(id));

    if (fresh.length > 0) {
      await prisma.noteShare.createMany({
        data: fresh.map((id) => ({ noteId: note.id, sharedWithId: id })),
        // Re-sharing with someone who already has it is a no-op, not an error:
        // the author is picking from a list that already shows them as holders.
        skipDuplicates: true,
      });
    }

    // No attachContent here, deliberately. Reaching this line means the screen
    // allowed the text, and an allowed screen records no event - so there was
    // never anything to attach. It used to be called anyway, which is how a
    // note ended up in the review queue carrying its own id: the console then
    // offered "restaurer" and "supprimer" on a surface that has no handler for
    // either, and both buttons did nothing at all.

    // Only the people who did not already have it are told, or every re-share
    // would ping the whole class again.
    await notifyRecipients({
      recipientIds: fresh,
      authorName: personName(note.user),
      noteTitle: noteDisplayTitle(note.title, note.lesson?.title),
      noteId: note.id,
    });

    return {
      ok: true,
      shared: fresh.length,
      alreadyShared: targets.length - fresh.length,
      refused,
    };
  },

  /** Takes the note back from one person. */
  async unshare(authorId: string, noteId: string, recipientId: string): Promise<boolean> {
    const res = await prisma.noteShare.deleteMany({
      where: { noteId, sharedWithId: recipientId, note: { userId: authorId } },
    });
    return res.count > 0;
  },

  /**
   * The recipient's side of unshare: a note somebody handed them leaves their
   * "Reçues". Scoped to their own row, so it reaches nobody else's copy, and
   * the author can still share it again.
   */
  async dismissReceived(recipientId: string, noteId: string): Promise<boolean> {
    const res = await prisma.noteShare.deleteMany({
      where: { noteId, sharedWithId: recipientId },
    });
    return res.count > 0;
  },
};

/**
 * Tells the teachers of every live class the student belongs to.
 *
 * Membership, not teaching: a teacher whose own note is refused has no
 * "professeur" above them, and telling their colleagues would be gossip rather
 * than supervision.
 *
 * A failure here is logged and swallowed. The share is already refused, and an
 * author who gets an error page instead of a refusal learns less about what
 * happened, not more.
 */
async function alertTeachersOf(input: {
  studentId: string;
  studentName: string;
  noteTitle: string;
  noteId: string;
  rules: FindingRule[];
}): Promise<number> {
  try {
    const rows = await prisma.classTeacher.findMany({
      where: { class: { ...LIVE_CLASS, members: { some: { userId: input.studentId } } } },
      select: { teacherId: true, class: { select: { id: true, name: true } } },
    });
    // One student can sit in two of the same teacher's classes.
    const byTeacher = new Map<string, { id: string; name: string }>();
    for (const row of rows) {
      if (!byTeacher.has(row.teacherId)) byTeacher.set(row.teacherId, row.class);
    }
    if (byTeacher.size === 0) return 0;

    // Named in plain French rather than as rule ids: the reader is a teacher,
    // not a moderator, and "slur, insult" means nothing to them.
    const labels = labelRules(input.rules);
    const detail = labels.length > 0 ? ` Motif : ${labels.join(", ")}.` : "";

    await prisma.notification.createMany({
      data: [...byTeacher].map(([teacherId, klass]) => ({
        userId: teacherId,
        type: "MODERATION_ALERT" as const,
        title: `Partage bloqué · ${klass.name}`,
        body:
          `${input.studentName} a tenté de partager la note « ${input.noteTitle} » ` +
          `dont le contenu a été jugé inapproprié. Le partage a été bloqué.${detail}`,
        metadata: {
          studentId: input.studentId,
          classId: klass.id,
          noteId: input.noteId,
          rules: labels,
        },
      })),
    });
    return byTeacher.size;
  } catch (error) {
    logger.error({ scope: "note-share", err: errorMessage(error) }, "failed to alert teachers");
    return 0;
  }
}

/** Tells the people who were just given the note. Never blocks the share. */
async function notifyRecipients(input: {
  recipientIds: string[];
  authorName: string;
  noteTitle: string;
  noteId: string;
}): Promise<void> {
  if (input.recipientIds.length === 0) return;
  try {
    await prisma.notification.createMany({
      data: input.recipientIds.map((userId) => ({
        userId,
        type: "NOTE_SHARED" as const,
        title: "Une note partagée avec vous",
        body: `${input.authorName} vous a partagé sa note « ${input.noteTitle} ».`,
        actionUrl: "/notes",
        metadata: { noteId: input.noteId },
      })),
    });
  } catch (error) {
    logger.error({ scope: "note-share", err: errorMessage(error) }, "failed to notify recipients");
  }
}
