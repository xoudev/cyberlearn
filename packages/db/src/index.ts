// @cyberlearn/db
// Prisma client, Supabase client factories, repositories, and database types.

export { prisma } from "./prisma.js";
export {
  moderationRepository,
  MODERATION_SURFACE,
  UNACTIONED_SURFACE,
  type ModerationSurface,
  type ScreenSurface,
  type ScreenInput,
  type ScreenResult,
  isActionableEvent,
} from "./repositories/moderation.repository.js";
export {
  lessonRepository,
  CATALOGUE_LESSON,
  lessonsVisibleTo,
} from "./repositories/lesson.repository.js";
export { banRepository, activeBanFilter, type BanView } from "./repositories/ban.repository.js";
export { adminMfaPinRepository } from "./repositories/admin-mfa-pin.repository.js";
export { accountDeletionRepository } from "./repositories/account-deletion.repository.js";
export {
  friendshipRepository,
  type FriendActivityRow,
  type FriendActor,
  type FriendEdge,
  type FriendPerson,
  type RequestResult,
} from "./repositories/friendship.repository.js";
export { statsRepository } from "./repositories/stats.repository.js";
export type {
  LandingStats,
  FeaturedPath,
  PublicCatalogPath,
  PublicPathDetail,
} from "./repositories/stats.repository.js";
export type {
  CatalogueFilters,
  LessonFilters,
  ConsoleLessonFolder,
  ConsoleLessonHit,
  ConsoleLessonOrigin,
  ConsoleLessonQuery,
  ConsoleLessonRow,
  ConsoleLessonSort,
  ConsoleLessonCreate,
  ConsoleLessonPathsChange,
  ConsoleLessonPrerequisitesChange,
  LessonCataloguePaths,
  LessonDeletionCheck,
  LessonOption,
  LessonPrerequisites,
  LessonRef,
  LessonStudioView,
} from "./repositories/lesson.repository.js";
export { badgeRepository } from "./repositories/badge.repository.js";
export {
  preferencesRepository,
  type PreferenceChanges,
} from "./repositories/preferences.repository.js";
export {
  userRepository,
  consoleUserWhere,
  generatedUsername,
  CONSOLE_PROFILE_ACTION,
  announcementAudienceWhere,
  type AnnouncementAudience,
  type ChangeRoleResult,
  type ConsoleProfile,
  type ConsoleProfileField,
  type ConsoleProfileReset,
  type ConsoleProfileUpdate,
  type ConsoleTarget,
  type ConsoleUserHit,
  type ConsoleUserQuery,
  type ConsoleUserRow,
  type ConsoleUserSort,
  type OwnConsoleAccount,
  type ProfileAccess,
  type ProfilePreviewCard,
} from "./repositories/user.repository.js";
export {
  placementRepository,
  PLACEMENT_RESET_ACTION,
  PLACEMENT_WAIVER_REASON,
  type PlacementResetResult,
} from "./repositories/placement.repository.js";
export { dashboardRepository } from "./repositories/dashboard.repository.js";
export {
  lessonProgressRepository,
  LESSON_CORRECTIONS,
  LESSON_CORRECTION_ACTION,
  type LessonCorrection,
  type LessonCorrectionResult,
} from "./repositories/lesson-progress.repository.js";
export {
  auditLogRepository,
  auditWhere,
  type AuditEntry,
  type AuditFilter,
  type AuditQuery,
  type AuditRow,
} from "./repositories/audit-log.repository.js";
// The names themselves are read from "@cyberlearn/db/audit-actions", which a
// test replacing this module with a fake leaves real.
export type { AuditAction } from "./audit-actions.js";
export {
  lastPage,
  type ConsolePage,
  type ConsoleSlice,
  type SortDir,
} from "./repositories/console-page.js";
export { classRepository, LIVE_CLASS_FILTER } from "./repositories/class.repository.js";
export {
  deleteAccount,
  type DeleteAccountOptions,
  type DeletionSummary,
} from "./rgpd/delete-account.js";
export {
  buildExportPayload,
  type ExportOptions,
  type ExportPayload,
} from "./rgpd/build-export.js";
export {
  purgeExpiredRecords,
  RETENTION_MONTHS,
  type RetentionSummary,
} from "./rgpd/retention.js";
export {
  erasureDate,
  findAccountsToErase,
  findAccountsToWarn,
  INACTIVITY,
  keepAccountByToken,
  recordInactivityNotice,
  type InactiveAccount,
} from "./rgpd/inactive-accounts.js";
export {
  resetProgress,
  type ResetProgressOptions,
  type ResetProgressSummary,
} from "./progress/reset-progress.js";
export {
  forumRepository,
  slugify,
  POSTS_PER_PAGE,
  TOPICS_PER_PAGE,
  type ForumAuthor,
  type ForumCategorySummary,
  type ForumTopicSummary,
  type ForumTopicView,
  type ForumPostView,
} from "./repositories/forum.repository.js";
export {
  pathRepository,
  CATALOGUE_PATH,
  PUBLISHED_PATH_LESSON,
  pathsVisibleTo,
} from "./repositories/path.repository.js";
export {
  certificateRepository,
  consoleCertificateWhere,
  CERTIFICATE_AUDIT_ACTION,
  type CertificateNotice,
  type ConsoleCertificateDetail,
  type ConsoleCertificateQuery,
  type ConsoleCertificateRow,
  type ConsoleCertificateSort,
  type ConsoleCertificateStatus,
  type ReinstateCertificateResult,
  type RevokeCertificateResult,
} from "./repositories/certificate.repository.js";
export { exerciseRepository } from "./repositories/exercise.repository.js";
export { writeupRepository } from "./repositories/writeup.repository.js";
export { mockExamRepository } from "./repositories/mock-exam.repository.js";
export {
  duelRepository,
  type DuelResults,
  type DuelTally,
} from "./repositories/duel.repository.js";
export {
  profileRepository,
  type BadgeCandidate,
  type ContributionTally,
  type ProfilePathRow,
} from "./repositories/profile.repository.js";
export {
  tournamentRepository,
  consoleSolveWhere,
  TOURNAMENT_SOLVE_AUDIT_ACTION,
  type ConsoleSolveQuery,
  type ConsoleSolveRow,
  type ConsoleSolveStatus,
  type OwnSolve,
  type SolveDecisionResult,
} from "./repositories/tournament.repository.js";
export type { CreateCertificateInput } from "./repositories/certificate.repository.js";
export {
  ratingRepository,
  consoleLessonRatingWhere,
  type ConsoleLessonRatingQuery,
  type ConsoleRatingRow,
} from "./repositories/rating.repository.js";
export {
  referenceRepository,
  cosmeticReferenceWhere,
  forumCategoryReferenceWhere,
  placementReferenceWhere,
  questReferenceWhere,
  type CosmeticReferenceQuery,
  type CosmeticReferenceRow,
  type ForumCategoryReferenceRow,
  type PlacementReferenceQuery,
  type PlacementReferenceRow,
  type QuestReferenceQuery,
  type QuestReferenceRow,
  type ReferenceQuery,
  type SeasonReferenceQuery,
  type SeasonReferenceRow,
} from "./repositories/reference.repository.js";
export {
  usageRepository,
  STALLED_AFTER_DAYS,
  type UsageActivityDay,
  type UsageLessonRow,
  type UsageSignup,
} from "./repositories/usage.repository.js";
export {
  cronRunRepository,
  cronRunAction,
  cronRunFrom,
  CRON_RUN_TARGET,
  WITHOUT_CRON_RUNS,
  type CronJobRuns,
  type CronRunInput,
  type CronRunSummary,
  type CronRunView,
} from "./repositories/cron-run.repository.js";
export {
  reviewCardRepository,
  LIVE_REVIEW_FILTER,
  type DueCardRow,
  type DueQuestionRow,
  type ReviewLessonRow,
  type ReviewSessionRow,
} from "./repositories/review-card.repository.js";
export {
  lessonQuizRepository,
  type RecordedQuizAnswer,
} from "./repositories/lesson-quiz.repository.js";
export {
  lessonPreviewRepository,
  LESSON_PREVIEW_TOKEN,
  LESSON_PREVIEW_TTL_MS,
} from "./repositories/lesson-preview.repository.js";
export {
  lessonVersionRepository,
  LESSON_CONTENT_SELECT,
  LESSON_VERSIONS_LISTED,
  lessonBaseOf,
  lessonContentHash,
  lessonContentOf,
  sameLessonContent,
  type LessonBase,
  type LessonContent,
  type LessonVersionRow,
  type PublishLessonInput,
  type PublishLessonResult,
} from "./repositories/lesson-version.repository.js";
export {
  lessonDraftRepository,
  type LessonDraftRow,
  type PublishLessonDraftResult,
  type SaveLessonDraftResult,
} from "./repositories/lesson-draft.repository.js";
export {
  lessonFileRepository,
  LESSON_FROM_FILE_ACTIONS,
  type LessonFileRow,
  type LessonOutsideFiles,
  type LessonFileCreate,
  type LessonFileWrite,
  type LessonFileWriteAction,
  type LessonFileWriteResult,
} from "./repositories/lesson-file.repository.js";
export {
  quizReportRepository,
  QUIZ_REPORT_REASONS,
  type QuizReportReasonValue,
  type ReportedQuiz,
} from "./repositories/quiz-report.repository.js";
export { qaRepository } from "./repositories/qa.repository.js";
export {
  noteRepository,
  type AttachResult,
  type CreateNoteRefusal,
  type NoteSummary,
} from "./repositories/note.repository.js";
export { noteCardRepository, type NoteCardRow } from "./repositories/note-card.repository.js";
export {
  noteImportRepository,
  type ImportBatchResult,
  type ImportItem,
} from "./repositories/note-import.repository.js";
export {
  searchRepository,
  MIN_SEARCH_LENGTH,
  type SearchRows,
  type PathSearchRow,
  type LessonSearchRow,
  type NoteSearchRow,
} from "./repositories/search.repository.js";
export {
  noteShareRepository,
  type ShareCandidate,
  type ShareRecipient,
  type ShareResult,
  type IncomingNote,
} from "./repositories/note-share.repository.js";
export {
  noteReportRepository,
  NOTE_REPORT_REASONS,
  type NoteReportOutcome,
  type NoteReportReasonValue,
  type ReportedNote,
} from "./repositories/note-report.repository.js";
export {
  onboardingRepository,
  type FirstDays,
  type OnboardingRecipient,
} from "./repositories/onboarding.repository.js";
export {
  messageRepository,
  INBOX_LIMIT,
  type ConversationSummary,
  type MessagePerson,
  type ThreadMessage,
} from "./repositories/message.repository.js";
export {
  noteFolderRepository,
  type CreateFolderRefusal,
  type MoveFolderRefusal,
  type NoteFolderSummary,
} from "./repositories/note-folder.repository.js";
export {
  contentModerationRepository,
  CONTENT_AUDIT_ACTION,
  CONTENT_SURFACES,
  type ConsoleContentQuery,
  type ConsoleContentRow,
  type ContentAuthor,
  type ContentGesture,
  type ContentGestureResult,
  type ContentNotice,
  type ContentSurface,
  type ModeratedContent,
  type ReviewableContent,
} from "./repositories/content-moderation.repository.js";
export {
  contentReportRepository,
  CONTENT_REPORT_REASONS,
  type ContentReportReasonValue,
  type ReportAgainstAuthor,
  type ReportedContent,
  type ReportQueue,
} from "./repositories/content-report.repository.js";
export {
  notificationRepository,
  notificationPageWhere,
  NOTIFICATION_BATCH_SIZE,
  NOTIFICATION_PAGE_MAX,
} from "./repositories/notification.repository.js";
export type {
  NotificationBatchAudit,
  NotificationCursor,
  NotificationItem,
  NotificationPage,
  NotificationPageQuery,
  NotificationRow,
} from "./repositories/notification.repository.js";
export { leaderboardRepository } from "./repositories/leaderboard.repository.js";
export type {
  LeaderboardEntry,
  CurrentUserPosition,
  FriendsBoard,
  PeriodBoard,
} from "./repositories/leaderboard.repository.js";
export { challengeRepository } from "./repositories/challenge.repository.js";
export type { ChallengeWithProgress } from "./repositories/challenge.repository.js";
export { quizRepository, EXAM_COOLDOWN_WAIVED_ACTION } from "./repositories/quiz.repository.js";
export type {
  QuizOption,
  DrawableQuestion,
  ScorableQuestion,
  ConsoleExamAttempt,
  WaiveCooldownResult,
} from "./repositories/quiz.repository.js";
export { questRepository } from "./repositories/quest.repository.js";
export type { QuestWithProgress } from "./repositories/quest.repository.js";
export { streakRepository } from "./repositories/streak.repository.js";
export type { StreakOverview } from "./repositories/streak.repository.js";
export {
  STREAK_CORRECTION_ACTION,
  type StreakCorrectionResult,
  type StreakCounters,
} from "./repositories/streak.repository.js";
export {
  BADGE_GRANT_ACTION,
  BADGE_REVOKE_ACTION,
  type BadgeGrantResult,
  type BadgeRevokeResult,
  type HeldBadge,
} from "./repositories/badge.repository.js";
export { xpLedgerRepository, type XpLedgerRow } from "./repositories/xp-ledger.repository.js";
export {
  adjustXp,
  XP_ADJUSTMENT_ACTION,
  type AdjustXpInput,
  type AdjustXpResult,
  type XpStanding,
} from "./xp/adjust.js";
export { cosmeticRepository } from "./repositories/cosmetic.repository.js";
export type { CosmeticWithState, EquippedCodes } from "./repositories/cosmetic.repository.js";
export { leagueRepository } from "./repositories/league.repository.js";
export type { PodLadderEntry } from "./repositories/league.visibility.js";
export { wrappedRepository } from "./repositories/wrapped.repository.js";
export { createSupabaseServerClient } from "./supabase/server.js";
export { createSupabaseBrowserClient } from "./supabase/client.js";
export { createSupabaseAdminClient } from "./supabase/admin.js";

// Re-export Prisma generated types for use across the monorepo
// (Prisma namespace gives consumers Prisma.TransactionClient & co.)
export type { Prisma } from "@prisma/client";
export { JSON_NULL_IN_DB } from "./json.js";
export type {
  User,
  UserPreferences,
  UserBadge,
  UserLessonProgress,
  UserPathProgress,
  UserPlacementResult,
  UserSkipWaiver,
  Lesson,
  LessonPrerequisite,
  Path,
  PathLesson,
  Badge,
  Rating,
  LessonQuestion,
  LessonAnswer,
  Note,
  NoteFolder,
  Certificate,
  Notification,
  ReviewCard,
  ReviewSession,
  ContactTicket,
  AuditLog,
  PlacementQuestion,
  Challenge,
  UserChallengeProgress,
  ChallengeHint,
  ChallengeHintReveal,
  Quiz,
  QuizQuestion,
  QuizAttempt,
  Quest,
  UserQuestProgress,
  Cosmetic,
  UserCosmetic,
  UserCosmeticLoadout,
  Season,
  LeagueMembership,
  XpLedger,
  WrappedSnapshot,
} from "@prisma/client";

export {
  UserRole,
  LeaderboardVisibility,
  Category,
  Difficulty,
  ContentStatus,
  ContentAudience,
  BadgeRarity,
  BadgeCriterionType,
  ProgressStatus,
  NotificationType,
  TicketTheme,
  TicketStatus,
  ChallengeType,
  QuestType,
  CosmeticType,
  SeasonStatus,
  LeagueDivision,
  XpSource,
  WrappedPeriod,
  LessonVersionSource,
} from "@prisma/client";
export {
  ticketRepository,
  OPEN_TICKET_STATUSES,
  isTicketOpen,
  CRITICAL_TICKET_THEMES,
  CRITICAL_TICKET_WHERE,
  LAST_TICKET_MESSAGE,
  awaitsTeamReply,
  compareTicketsForQueue,
  consoleTicketWhere,
  isCriticalTicket,
  needsTeam,
  type AddMessageResult,
  type AddNoteResult,
  type AssignTicketResult,
  type ConsoleTicketHit,
  type QueueTicket,
} from "./repositories/ticket.repository.js";
