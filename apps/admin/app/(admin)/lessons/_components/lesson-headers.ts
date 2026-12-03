import type { Crumb } from "../../_components/admin-ui";
import type { GridColumn } from "../../_components/data-grid";
import type { FormRow } from "../../_components/page-skeletons";

/**
 * What the pages under the lesson list and their loading states share: the
 * trail, the titles, the sync page's figures and the shape of the lesson
 * form. Written once here, so a skeleton cannot drift from the page it stands
 * in for. The lists' own constants are in lesson-columns.ts.
 */

/** The trail of the pages under the list, back to it. */
export const LESSON_CRUMBS = [
  { label: "Contenu" },
  { label: "Leçons", href: "/lessons" },
] as const satisfies readonly [Crumb, Crumb];

export const NEW_LESSON_HEADER = {
  crumbs: LESSON_CRUMBS,
  title: "Créer une leçon",
};

export const IMPORT_HEADER = {
  crumbs: LESSON_CRUMBS,
  title: "Importer une leçon MDX",
  description:
    "Format : frontmatter YAML + corps MDX · 500 Ko au plus · extension .mdx uniquement · une leçon déjà en base se met à jour, après comparaison",
};

export const REPORTS_HEADER = {
  crumbs: LESSON_CRUMBS,
  title: "Questions signalées",
};

export const SYNC_HEADER = {
  crumbs: LESSON_CRUMBS,
  title: "Synchroniser avec le dépôt",
  description:
    "Les leçons de content/lessons, les parcours de content/paths et leurs examens de content/quizzes, comparés à la base. Rien n'est écrit sans confirmation, et rien n'est publié : les nouvelles leçons et les nouveaux parcours arrivent en brouillon. Le slug, le statut et l'image de couverture d'une leçon existante ne changent jamais.",
};

export const SYNC_KPI_LABELS = [
  "À mettre à jour",
  "Déjà à jour",
  "Pas encore importées",
  "Parcours à synchroniser",
  "Fichiers illisibles",
] as const;

/**
 * Every rating of one lesson, the page its studio links to under the latest
 * few. Its trail is LESSON_CRUMBS and the lesson's title.
 */
export const LESSON_RATINGS_HEADER = {
  title: "Avis des apprenants",
  description:
    "La note et le commentaire laissés en fin de leçon, du plus récent au plus ancien. Les commentaires ne sont montrés qu'à l'équipe, jamais aux autres apprenants.",
};

export const LESSON_RATING_KPI_LABELS = ["Note moyenne", "Avis"] as const;

export const LESSON_PROGRESS_HEADER = {
  title: "Progression des apprenants",
  description:
    "Qui a commencé la leçon, qui l'a finie, et où s'arrêtent ceux qui ne reviennent pas : le dernier quiz auquel ils ont répondu, chaque section se débloquant par le sien. Les comptes de l'équipe ne sont pas comptés.",
};

export const LESSON_PROGRESS_KPI_LABELS = [
  "Commencée",
  "Terminée",
  "Arrêtée en route",
  "Bonnes réponses",
] as const;

export const LESSON_PROGRESS_COLUMNS: readonly GridColumn[] = [
  { label: "#", sortable: true },
  { label: "Question" },
  { label: "Réponses", align: "right", sortable: true },
  { label: "Bonnes réponses", align: "right", sortable: true },
  { label: "Arrêtés après", align: "right", sortable: true },
];

export const LESSON_HEALTH_HEADER = {
  crumbs: LESSON_CRUMBS,
  title: "Leçons à retravailler en priorité",
  description:
    "Synthèse des leçons publiées du catalogue classées par urgence : signalements ouverts, taux d'abandon (> 7 jours sans retour), notes moyennes basses et quiz difficiles. Les comptes de l'équipe sont exclus.",
};

export const LESSON_HEALTH_KPI_LABELS = [
  "Prioritaires",
  "Signalements ouverts",
  "Abandon >= 25 %",
  "Note < 4 / 5",
] as const;

export const LESSON_HEALTH_COLUMNS: readonly GridColumn[] = [
  { label: "Leçon", sortable: true },
  { label: "Signaux" },
  { label: "Abandon", align: "right", sortable: true },
  { label: "Quiz", align: "right", sortable: true },
  { label: "Note", align: "right", sortable: true },
  { label: "Signalements", align: "right", sortable: true },
  { label: "Actions", align: "right" },
];

export const LESSON_RATING_COLUMNS: readonly GridColumn[] = [
  { label: "Note" },
  { label: "Commentaire" },
  { label: "Apprenant" },
  { label: "Date", align: "right" },
];

/**
 * The shape of the lesson creation form, for its loading state: reference
 * and slug, title, description, category and difficulty, duration and
 * reward, the cover, the editor.
 */
export const LESSON_FORM_ROWS: readonly FormRow[] = [
  2,
  1,
  { height: 90 },
  2,
  2,
  { height: 120 },
  { height: 520 },
];
