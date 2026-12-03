import { lessonReaderMethods } from "./lesson/lesson-reader.js";
import { lessonConsoleMethods } from "./lesson/lesson-console.js";

export {
  CATALOGUE_LESSON,
  catalogueWhere,
  lessonsVisibleTo,
  type CatalogueFilters,
  type ConsoleLessonCreate,
  type ConsoleLessonFolder,
  type ConsoleLessonHit,
  type ConsoleLessonOrigin,
  type ConsoleLessonPathsChange,
  type ConsoleLessonPrerequisitesChange,
  type ConsoleLessonQuery,
  type ConsoleLessonRow,
  type ConsoleLessonSort,
  type LessonCataloguePaths,
  type LessonDeletionCheck,
  type LessonFilters,
  type LessonOption,
  type LessonPrerequisites,
  type LessonRef,
  type LessonStudioView,
} from "./lesson/lesson-types.js";

export const lessonRepository = {
  ...lessonReaderMethods,
  ...lessonConsoleMethods,
};
