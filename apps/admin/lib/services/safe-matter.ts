import matter from "gray-matter";

function disabledFrontmatterEngine(): never {
  throw new Error("Les moteurs d'exécution dans le frontmatter sont désactivés.");
}

const DISABLED_ENGINES = {
  js: disabledFrontmatterEngine,
  javascript: disabledFrontmatterEngine,
  coffee: disabledFrontmatterEngine,
  coffeescript: disabledFrontmatterEngine,
};

/**
 * Parses YAML frontmatter without gray-matter's JS/CoffeeScript eval engines.
 * Passing a fresh options object also disables gray-matter's internal string cache.
 */
export function parseSafeMatter(content: string): matter.GrayMatterFile<string> {
  return matter(content, { engines: DISABLED_ENGINES });
}
