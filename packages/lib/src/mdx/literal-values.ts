import {
  type EsNode,
  type MdNode,
  type MdxPlace,
  startOfEsNode,
  startOfNode,
} from "./attributes.js";
import { isLessonComponentName } from "./names.js";

/**
 * Values between a lesson's braces, never code.
 *
 * A lesson is written by an admin or a teacher and rendered on the server, and
 * MDX turns every `{...}` into JavaScript. The lesson page runs it through
 * next-mdx-remote, which removes imports and exports and refuses a list of
 * dangerous names. The save-time check did neither: it evaluated the author's
 * braces as they were, so an attribute written as a function that throws
 * `process.env` came back to the author as the error message, variables and
 * all.
 *
 * Lessons never needed code there. Every Quiz, challenge and playground in
 * content/ passes values: text, numbers, true or false, lists and objects of
 * those. So this is an allowlist rather than a blocklist: an attribute's braces
 * must hold a value written out in full, and anything else - a name, a call, an
 * operator, a template with `${}` - is refused before a line of it is
 * generated. What cannot run cannot leak.
 *
 * It sits in LESSON_REMARK_PLUGINS, so the page and the check both apply it.
 */

/**
 * Why a piece of MDX was refused, in French, for the person who wrote it, and
 * where: the value itself when it can be pointed at (the `True` of a list),
 * otherwise its attribute or its tag. Relative to the source that was parsed.
 */
export class LessonMdxValueError extends Error {
  override name = "LessonMdxValueError";
  readonly place: MdxPlace | null;

  constructor(message: string, place: MdxPlace | null = null) {
    super(message);
    this.place = place;
  }
}

/** Names a value may use: they are values themselves, not references. */
const VALUE_NAMES = new Set(["undefined", "NaN", "Infinity"]);

export function remarkLiteralValuesOnly() {
  return (tree: unknown): void => {
    visit(tree);
  };
}

function isNode(value: unknown): value is MdNode {
  return typeof value === "object" && value !== null && typeof (value as MdNode).type === "string";
}

function visit(node: unknown): void {
  if (!isNode(node)) return;

  if (node.children) {
    // Imports and exports are dropped, as next-mdx-remote drops them on the
    // page: a lesson cannot bring in modules, and an `export const` is code
    // run as the module loads.
    node.children = node.children.filter((child) => !isNode(child) || child.type !== "mdxjsEsm");
  }

  if (node.type === "mdxFlowExpression" || node.type === "mdxTextExpression") {
    // remarkStripProseExpressions runs first and removes these. Meeting one
    // means the plugins were reordered, and then it is refused, not run.
    throw new LessonMdxValueError(
      "Des accolades ne sont acceptées que comme valeur d'un attribut de composant.",
      startOfNode(node),
    );
  }

  if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
    checkElement(node);
  }

  for (const child of node.children ?? []) visit(child);
}

/** Safe lowercase HTML tags allowed inside MDX prose alongside lesson components. */
const SAFE_HTML_TAGS = new Set([
  "a",
  "abbr",
  "b",
  "blockquote",
  "br",
  "caption",
  "code",
  "col",
  "colgroup",
  "dd",
  "del",
  "details",
  "dfn",
  "div",
  "dl",
  "dt",
  "em",
  "figcaption",
  "figure",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "img",
  "ins",
  "kbd",
  "li",
  "mark",
  "ol",
  "p",
  "pre",
  "q",
  "s",
  "samp",
  "small",
  "span",
  "strong",
  "sub",
  "summary",
  "sup",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "u",
  "ul",
  "var",
  "wbr",
]);

const FORBIDDEN_ATTRS = new Set(["dangerouslysetinnerhtml", "srcdoc", "formaction", "style"]);
const URL_ATTRS = new Set(["href", "src", "action", "xlink:href"]);
const SAFE_URL_SCHEME = /^(https?:|mailto:|\/|#)/i;

function isForbiddenAttr(attributeName: string): boolean {
  const lower = attributeName.toLowerCase();
  if (FORBIDDEN_ATTRS.has(lower)) return true;
  return /^on[a-z]+$/.test(lower);
}

function isUnsafeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed === "") return false;
  // Relative paths without scheme (no colon before first slash/query/hash) are safe.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return false;
  return !SAFE_URL_SCHEME.test(trimmed);
}

function checkElement(element: MdNode): void {
  const name = element.name ?? "";
  // <a.b> reads a property of whatever `a` is; a lesson only uses plain tags.
  if (/[.:]/.test(name)) {
    throw new LessonMdxValueError(
      `La balise <${name}> n'est pas acceptée dans une leçon.`,
      startOfNode(element),
    );
  }

  // Lowercase HTML tags must be in the safe Markdown subset; uppercase tags
  // must be registered lesson components (or pass through for check.ts's
  // component-name check when custom uppercase names appear in tests).
  const firstChar = name.charAt(0);
  const isLowercase = firstChar !== "" && firstChar === firstChar.toLowerCase();
  if (isLowercase && !SAFE_HTML_TAGS.has(name) && !isLessonComponentName(name)) {
    throw new LessonMdxValueError(
      `La balise HTML <${name}> n'est pas autorisée dans une leçon.`,
      startOfNode(element),
    );
  }

  for (const attribute of element.attributes ?? []) {
    if (!isNode(attribute)) continue;
    if (attribute.type === "mdxJsxExpressionAttribute") {
      throw new LessonMdxValueError(
        `<${name}> : un attribut s'écrit nom={valeur}. Un bloc {...} seul dans la balise n'est pas accepté.`,
        startOfNode(attribute) ?? startOfNode(element),
      );
    }
    if (attribute.type !== "mdxJsxAttribute") continue;

    // SAFETY: an mdxJsxAttribute has a string name and a value that is a
    // string, null, or an mdxJsxAttributeValueExpression carrying its ESTree.
    const { name: attributeName, value } = attribute as unknown as {
      name: string;
      value: unknown;
    };
    const at = startOfNode(attribute) ?? startOfNode(element);
    if (isForbiddenAttr(attributeName)) {
      throw new LessonMdxValueError(
        `<${name}>, attribut « ${attributeName} » : cet attribut n'est pas autorisé dans une leçon.`,
        at,
      );
    }
    if (typeof value === "string") {
      if (URL_ATTRS.has(attributeName.toLowerCase()) && isUnsafeUrl(value)) {
        throw new LessonMdxValueError(
          `<${name}>, attribut « ${attributeName} » : seules les adresses https://, http://, mailto: ou relatives sont autorisées.`,
          at,
        );
      }
      continue;
    }
    if (typeof value !== "object" || value === null) continue;
    checkAttributeValue(name, attributeName, value, at);
  }
}

function checkAttributeValue(
  element: string,
  attribute: string,
  value: { value?: unknown; data?: unknown },
  at: MdxPlace | null,
): void {
  const where = `<${element}>, attribut « ${attribute} »`;
  // SAFETY: micromark-extension-mdx-expression attaches the parsed program
  // as data.estree; its absence is handled as a refusal just below.
  const program = (value.data as { estree?: EsNode } | undefined)?.estree;
  const body = program?.body;
  const statement = Array.isArray(body) && body.length === 1 ? (body[0] as EsNode) : null;
  if (statement?.type !== "ExpressionStatement") {
    throw new LessonMdxValueError(`${where} : les accolades doivent contenir une valeur.`, at);
  }

  const problem = problemIn(statement.expression as EsNode);
  if (problem !== null) {
    throw new LessonMdxValueError(`${where} : ${problem.text}`, startOfEsNode(problem.node) ?? at);
  }
  if (URL_ATTRS.has(attribute.toLowerCase())) {
    const expr = statement.expression as EsNode;
    const rawUrl =
      expr.type === "Literal" && typeof expr.value === "string"
        ? expr.value
        : expr.type === "TemplateLiteral" && Array.isArray(expr.quasis)
          ? (expr.quasis as { value?: { cooked?: string } }[])
              .map((q) => q.value?.cooked ?? "")
              .join("")
          : null;
    if (rawUrl !== null && isUnsafeUrl(rawUrl)) {
      throw new LessonMdxValueError(
        `${where} : seules les adresses https://, http://, mailto: ou relatives sont autorisées.`,
        at,
      );
    }
  }
}

/** What makes an expression more than a value, and the node that does. */
interface ValueProblem {
  text: string;
  node: EsNode;
}

/** What makes an expression more than a value, or null when it is one. */
function problemIn(node: EsNode): ValueProblem | null {
  switch (node.type) {
    case "Literal":
      return null;

    case "TemplateLiteral":
      return (node.expressions as unknown[]).length === 0
        ? null
        : {
            text: "un texte entre ` ` ne peut pas contenir ${...}. Écris \\${ si c'est du code à montrer.",
            node,
          };

    case "ArrayExpression":
      for (const item of node.elements as (EsNode | null)[]) {
        if (item === null) continue;
        const problem =
          item.type === "SpreadElement" ? { text: spreadProblem(), node: item } : problemIn(item);
        if (problem !== null) return problem;
      }
      return null;

    case "ObjectExpression":
      for (const property of node.properties as EsNode[]) {
        const problem = propertyProblem(property);
        if (problem !== null) return problem;
      }
      return null;

    case "UnaryExpression": {
      const argument = node.argument as EsNode;
      const signed =
        (node.operator === "-" || node.operator === "+") &&
        argument.type === "Literal" &&
        typeof argument.value === "number";
      return signed ? null : { text: notAValue(), node };
    }

    case "Identifier": {
      const name = String(node.name);
      if (VALUE_NAMES.has(name)) return null;
      if (name === "True" || name === "False" || name === "None") {
        return { text: pythonAdvice(name), node };
      }
      return {
        text: `« ${name} » est un nom, pas une valeur. Écris la valeur elle-même, ou "${name}" entre guillemets si c'est du texte.`,
        node,
      };
    }

    default:
      return { text: notAValue(), node };
  }
}

function propertyProblem(property: EsNode): ValueProblem | null {
  if (property.type !== "Property") return { text: spreadProblem(), node: property };
  if (property.computed === true || property.method === true || property.kind !== "init") {
    return { text: "une clé d'objet s'écrit clé: valeur.", node: property };
  }
  if (property.shorthand === true) {
    const key = property.key as EsNode;
    return {
      text: `« ${String(key.name)} » seul n'est pas une valeur : écris ${String(key.name)}: suivi de sa valeur.`,
      node: property,
    };
  }
  return problemIn(property.value as EsNode);
}

function spreadProblem(): string {
  return "« ... » n'est pas accepté : écris chaque élément.";
}

function notAValue(): string {
  return "entre accolades, seules des valeurs écrites en toutes lettres sont acceptées (texte, nombre, true, false, null, liste [...] ou objet {...}), pas un calcul.";
}

/**
 * The mistake that happened: an author thinking in Python writes `True`, and
 * between braces that is JavaScript, where it does not exist.
 */
function pythonAdvice(name: "True" | "False" | "None"): string {
  const js = name === "None" ? "null" : name.toLowerCase();
  return (
    `« ${name} » n'existe pas ici : entre accolades, c'est du JavaScript. ` +
    `Écris ${js}, ou "${name}" entre guillemets si c'est le texte que Python doit afficher.`
  );
}
