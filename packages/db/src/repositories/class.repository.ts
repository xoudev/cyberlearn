// Classes and who is in them.
//
// Every read here is scoped by the caller's own membership or teaching, not by
// a role: Prisma connects as the table owner and therefore bypasses RLS, so the
// policies in 20260915120000_classes_and_teacher_role are a second line of
// defence over the Data API rather than the one enforcing these queries. The
// scoping has to be in the where clause.

import { LIVE_CLASS_FILTER, classStructureMethods } from "./class/class-structure.js";
import { classMembershipMethods } from "./class/class-membership.js";
import { classContentMethods } from "./class/class-content.js";

export { LIVE_CLASS_FILTER };

export const classRepository = {
  ...classStructureMethods,
  ...classMembershipMethods,
  ...classContentMethods,
};
