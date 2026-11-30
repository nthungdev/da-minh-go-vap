/**
 * Pure, deterministic migrator that replaces legacy Tailwind utility classes in
 * raw HTML markdown posts with scoped self-contained CSS rules.
 *
 * Only classes present in the audited 88-class legacy safelist and not already
 * defined in the post's own `<style>` block(s) are rewritten. Running the
 * migrator repeatedly on an already-migrated body is idempotent.
 */

export const MIGRATED_STYLE_ATTR = 'data-legacy-migrated="true"';
export const MIGRATED_STYLE_MARKER = "/* migrated-legacy-tailwind-css */";
export const MIGRATED_CLASS_PREFIX = "ndmgv-tw-";

type MediaBreakpoint = "640px" | "768px" | "1024px" | "1280px" | "1536px";

interface MediaRuleFragment {
  media: MediaBreakpoint;
  declarations: string;
}

interface LegacyTailwindRule {
  source: string;
  scopedClass: string;
  /** Custom CSS selector relative to `.${scopedClass}` (defaults to `.${scopedClass}`). */
  selectorSuffix?: string;
  declarations: string;
  /** Optional breakpoint wrapping `declarations`. */
  media?: MediaBreakpoint;
  /** Additional responsive rules attached to the same scoped class (e.g. `container`). */
  extraMedia?: readonly MediaRuleFragment[];
}

export interface LegacyMarkdownTailwindMigrationResult {
  changed: boolean;
  body: string;
  migratedClasses: string[];
  unmappedClasses: string[];
}

const MEDIA_BREAKPOINT_ORDER: readonly MediaBreakpoint[] = [
  "640px",
  "768px",
  "1024px",
  "1280px",
  "1536px",
];

/**
 * Canonical ordered table of all 88 audited legacy Tailwind utility classes.
 * Order mirrors mobile-first utility cascade so combinations like
 * `text-xl leading-relaxed` and `transition-transform duration-300 ease-in-out`
 * produce identical computed styles to Tailwind v4 + `globals.css`.
 */
const LEGACY_TAILWIND_RULES: readonly LegacyTailwindRule[] = [
  // Layout and display
  {
    source: "block",
    scopedClass: "ndmgv-tw-block",
    declarations: "display: block;",
  },
  {
    source: "flex",
    scopedClass: "ndmgv-tw-flex",
    declarations: "display: flex;",
  },
  {
    source: "grid",
    scopedClass: "ndmgv-tw-grid",
    declarations: "display: grid;",
  },
  {
    source: "container",
    scopedClass: "ndmgv-tw-container",
    declarations: "width: 100%;",
    extraMedia: [
      { media: "640px", declarations: "max-width: 40rem;" },
      { media: "768px", declarations: "max-width: 48rem;" },
      { media: "1024px", declarations: "max-width: 64rem;" },
      { media: "1280px", declarations: "max-width: 80rem;" },
      { media: "1536px", declarations: "max-width: 96rem;" },
    ],
  },
  {
    source: "overflow-hidden",
    scopedClass: "ndmgv-tw-overflow-hidden",
    declarations: "overflow: hidden;",
  },

  // Flex and grid (base)
  {
    source: "flex-1",
    scopedClass: "ndmgv-tw-flex-1",
    declarations: "flex: 1;",
  },
  {
    source: "flex-col",
    scopedClass: "ndmgv-tw-flex-col",
    declarations: "flex-direction: column;",
  },
  {
    source: "flex-wrap",
    scopedClass: "ndmgv-tw-flex-wrap",
    declarations: "flex-wrap: wrap;",
  },
  {
    source: "basis-[30%]",
    scopedClass: "ndmgv-tw-basis-30pct",
    declarations: "flex-basis: 30%;",
  },
  {
    source: "basis-[70%]",
    scopedClass: "ndmgv-tw-basis-70pct",
    declarations: "flex-basis: 70%;",
  },
  {
    source: "grid-cols-1",
    scopedClass: "ndmgv-tw-grid-cols-1",
    declarations: "grid-template-columns: repeat(1, minmax(0, 1fr));",
  },
  {
    source: "grid-cols-2",
    scopedClass: "ndmgv-tw-grid-cols-2",
    declarations: "grid-template-columns: repeat(2, minmax(0, 1fr));",
  },
  {
    source: "items-center",
    scopedClass: "ndmgv-tw-items-center",
    declarations: "align-items: center;",
  },
  {
    source: "items-start",
    scopedClass: "ndmgv-tw-items-start",
    declarations: "align-items: flex-start;",
  },
  {
    source: "justify-center",
    scopedClass: "ndmgv-tw-justify-center",
    declarations: "justify-content: center;",
  },
  {
    source: "gap-4",
    scopedClass: "ndmgv-tw-gap-4",
    declarations: "gap: 1rem;",
  },
  {
    source: "gap-6",
    scopedClass: "ndmgv-tw-gap-6",
    declarations: "gap: 1.5rem;",
  },
  {
    source: "gap-8",
    scopedClass: "ndmgv-tw-gap-8",
    declarations: "gap: 2rem;",
  },

  // Sizing and media framing
  {
    source: "aspect-[4/3]",
    scopedClass: "ndmgv-tw-aspect-4-3",
    declarations: "aspect-ratio: 4 / 3;",
  },
  {
    source: "w-full",
    scopedClass: "ndmgv-tw-w-full",
    declarations: "width: 100%;",
  },
  {
    source: "min-w-[250px]",
    scopedClass: "ndmgv-tw-min-w-250px",
    declarations: "min-width: 250px;",
  },
  {
    source: "max-w-5xl",
    scopedClass: "ndmgv-tw-max-w-5xl",
    declarations: "max-width: 64rem;",
  },
  {
    source: "h-auto",
    scopedClass: "ndmgv-tw-h-auto",
    declarations: "height: auto;",
  },
  {
    source: "h-full",
    scopedClass: "ndmgv-tw-h-full",
    declarations: "height: 100%;",
  },
  {
    source: "h-80",
    scopedClass: "ndmgv-tw-h-80",
    declarations: "height: 20rem;",
  },
  {
    source: "h-[300px]",
    scopedClass: "ndmgv-tw-h-300px",
    declarations: "height: 300px;",
  },
  {
    source: "max-h-72",
    scopedClass: "ndmgv-tw-max-h-72",
    declarations: "max-height: 18rem;",
  },
  {
    source: "object-contain",
    scopedClass: "ndmgv-tw-object-contain",
    declarations: "object-fit: contain;",
  },
  {
    source: "object-cover",
    scopedClass: "ndmgv-tw-object-cover",
    declarations: "object-fit: cover;",
  },

  // Spacing and rhythm
  {
    source: "mx-auto",
    scopedClass: "ndmgv-tw-mx-auto",
    declarations: "margin-left: auto; margin-right: auto;",
  },
  {
    source: "my-8",
    scopedClass: "ndmgv-tw-my-8",
    declarations: "margin-top: 2rem; margin-bottom: 2rem;",
  },
  {
    source: "mt-2",
    scopedClass: "ndmgv-tw-mt-2",
    declarations: "margin-top: 0.5rem;",
  },
  {
    source: "mt-6",
    scopedClass: "ndmgv-tw-mt-6",
    declarations: "margin-top: 1.5rem;",
  },
  {
    source: "mt-8",
    scopedClass: "ndmgv-tw-mt-8",
    declarations: "margin-top: 2rem;",
  },
  {
    source: "mt-10",
    scopedClass: "ndmgv-tw-mt-10",
    declarations: "margin-top: 2.5rem;",
  },
  {
    source: "mb-4",
    scopedClass: "ndmgv-tw-mb-4",
    declarations: "margin-bottom: 1rem;",
  },
  {
    source: "mb-8",
    scopedClass: "ndmgv-tw-mb-8",
    declarations: "margin-bottom: 2rem;",
  },
  {
    source: "mb-12",
    scopedClass: "ndmgv-tw-mb-12",
    declarations: "margin-bottom: 3rem;",
  },
  {
    source: "p-6",
    scopedClass: "ndmgv-tw-p-6",
    declarations: "padding: 1.5rem;",
  },
  {
    source: "p-8",
    scopedClass: "ndmgv-tw-p-8",
    declarations: "padding: 2rem;",
  },
  {
    source: "px-6",
    scopedClass: "ndmgv-tw-px-6",
    declarations: "padding-left: 1.5rem; padding-right: 1.5rem;",
  },
  {
    source: "py-4",
    scopedClass: "ndmgv-tw-py-4",
    declarations: "padding-top: 1rem; padding-bottom: 1rem;",
  },
  {
    source: "space-y-6",
    scopedClass: "ndmgv-tw-space-y-6",
    selectorSuffix: " > :not([hidden]) ~ :not([hidden])",
    declarations: "margin-top: 1.5rem;",
  },
  {
    source: "space-y-10",
    scopedClass: "ndmgv-tw-space-y-10",
    selectorSuffix: " > :not([hidden]) ~ :not([hidden])",
    declarations: "margin-top: 2.5rem;",
  },

  // Typography (base)
  {
    source: "font-sans",
    scopedClass: "ndmgv-tw-font-sans",
    declarations:
      "font-family: var(--font-nunito), ui-sans-serif, system-ui, sans-serif;",
  },
  {
    source: "font-semibold",
    scopedClass: "ndmgv-tw-font-semibold",
    declarations: "font-weight: 600;",
  },
  {
    source: "font-bold",
    scopedClass: "ndmgv-tw-font-bold",
    declarations: "font-weight: 700;",
  },
  {
    source: "italic",
    scopedClass: "ndmgv-tw-italic",
    declarations: "font-style: italic;",
  },
  {
    source: "text-center",
    scopedClass: "ndmgv-tw-text-center",
    declarations: "text-align: center;",
  },
  {
    source: "text-right",
    scopedClass: "ndmgv-tw-text-right",
    declarations: "text-align: right;",
  },
  {
    source: "text-sm",
    scopedClass: "ndmgv-tw-text-sm",
    declarations:
      "font-size: 0.875rem; line-height: var(--ndmgv-leading, 1.25rem);",
  },
  {
    source: "text-base",
    scopedClass: "ndmgv-tw-text-base",
    declarations: "font-size: 1rem; line-height: var(--ndmgv-leading, 1.5rem);",
  },
  {
    source: "text-xl",
    scopedClass: "ndmgv-tw-text-xl",
    declarations:
      "font-size: 1.25rem; line-height: var(--ndmgv-leading, 1.75rem);",
  },
  {
    source: "text-3xl",
    scopedClass: "ndmgv-tw-text-3xl",
    declarations:
      "font-size: 1.875rem; line-height: var(--ndmgv-leading, 2.25rem);",
  },
  {
    source: "leading-relaxed",
    scopedClass: "ndmgv-tw-leading-relaxed",
    declarations: "--ndmgv-leading: 1.625; line-height: 1.625;",
  },

  // Colors, borders, radii, shadows, and interaction
  {
    source: "bg-gray-50",
    scopedClass: "ndmgv-tw-bg-gray-50",
    declarations: "background-color: #f9fafb;",
  },
  {
    source: "bg-white",
    scopedClass: "ndmgv-tw-bg-white",
    declarations: "background-color: #ffffff;",
  },
  {
    source: "text-blue-600",
    scopedClass: "ndmgv-tw-text-blue-600",
    declarations: "color: #2563eb;",
  },
  {
    source: "text-gray-500",
    scopedClass: "ndmgv-tw-text-gray-500",
    declarations: "color: #6b7280;",
  },
  {
    source: "text-gray-600",
    scopedClass: "ndmgv-tw-text-gray-600",
    declarations: "color: #4b5563;",
  },
  {
    source: "text-gray-700",
    scopedClass: "ndmgv-tw-text-gray-700",
    declarations: "color: #374151;",
  },
  {
    source: "text-gray-800",
    scopedClass: "ndmgv-tw-text-gray-800",
    declarations: "color: #1f2937;",
  },
  {
    source: "border-l-4",
    scopedClass: "ndmgv-tw-border-l-4",
    declarations: "border-left-style: solid; border-left-width: 4px;",
  },
  {
    source: "border-blue-500",
    scopedClass: "ndmgv-tw-border-blue-500",
    declarations: "border-color: #3b82f6;",
  },
  {
    source: "rounded-lg",
    scopedClass: "ndmgv-tw-rounded-lg",
    declarations: "border-radius: var(--radius, 0.5rem);",
  },
  {
    source: "rounded-xl",
    scopedClass: "ndmgv-tw-rounded-xl",
    declarations: "border-radius: calc(var(--radius, 0.5rem) * 1.4);",
  },
  {
    source: "rounded-2xl",
    scopedClass: "ndmgv-tw-rounded-2xl",
    declarations: "border-radius: calc(var(--radius, 0.5rem) * 1.8);",
  },
  {
    source: "shadow-sm",
    scopedClass: "ndmgv-tw-shadow-sm",
    declarations: "box-shadow: 0 2px 8px 0 rgb(15 23 42 / 0.06);",
  },
  {
    source: "shadow-md",
    scopedClass: "ndmgv-tw-shadow-md",
    declarations:
      "box-shadow: 0 4px 16px -2px rgb(15 23 42 / 0.08), 0 2px 6px -2px rgb(15 23 42 / 0.04);",
  },
  {
    source: "shadow-lg",
    scopedClass: "ndmgv-tw-shadow-lg",
    declarations:
      "box-shadow: 0 10px 28px -4px rgb(15 23 42 / 0.12), 0 4px 10px -4px rgb(15 23 42 / 0.05);",
  },
  {
    source: "cursor-zoom-in",
    scopedClass: "ndmgv-tw-cursor-zoom-in",
    declarations: "cursor: zoom-in;",
  },
  {
    source: "transition-transform",
    scopedClass: "ndmgv-tw-transition-transform",
    declarations:
      "transition-property: transform, translate, scale, rotate; transition-duration: 150ms; transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);",
  },
  {
    source: "duration-300",
    scopedClass: "ndmgv-tw-duration-300",
    declarations: "transition-duration: 300ms;",
  },
  {
    source: "ease-in-out",
    scopedClass: "ndmgv-tw-ease-in-out",
    declarations: "transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);",
  },
  {
    source: "hover:scale-105",
    scopedClass: "ndmgv-tw-hover-scale-105",
    selectorSuffix: ":hover",
    declarations: "transform: scale(1.05);",
  },
  {
    source: "hover:underline",
    scopedClass: "ndmgv-tw-hover-underline",
    selectorSuffix: ":hover",
    declarations: "text-decoration-line: underline;",
  },

  // Responsive sm (min-width: 640px)
  {
    source: "sm:grid-cols-2",
    scopedClass: "ndmgv-tw-sm-grid-cols-2",
    media: "640px",
    declarations: "grid-template-columns: repeat(2, minmax(0, 1fr));",
  },

  // Responsive md (min-width: 768px)
  {
    source: "md:grid-cols-1",
    scopedClass: "ndmgv-tw-md-grid-cols-1",
    media: "768px",
    declarations: "grid-template-columns: repeat(1, minmax(0, 1fr));",
  },
  {
    source: "md:grid-cols-2",
    scopedClass: "ndmgv-tw-md-grid-cols-2",
    media: "768px",
    declarations: "grid-template-columns: repeat(2, minmax(0, 1fr));",
  },
  {
    source: "md:grid-cols-3",
    scopedClass: "ndmgv-tw-md-grid-cols-3",
    media: "768px",
    declarations: "grid-template-columns: repeat(3, minmax(0, 1fr));",
  },
  {
    source: "md:grid-cols-4",
    scopedClass: "ndmgv-tw-md-grid-cols-4",
    media: "768px",
    declarations: "grid-template-columns: repeat(4, minmax(0, 1fr));",
  },
  {
    source: "md:p-10",
    scopedClass: "ndmgv-tw-md-p-10",
    media: "768px",
    declarations: "padding: 2.5rem;",
  },
  {
    source: "md:text-lg",
    scopedClass: "ndmgv-tw-md-text-lg",
    media: "768px",
    declarations:
      "font-size: 1.125rem; line-height: var(--ndmgv-leading, 1.75rem);",
  },
  {
    source: "md:text-2xl",
    scopedClass: "ndmgv-tw-md-text-2xl",
    media: "768px",
    declarations: "font-size: 1.5rem; line-height: var(--ndmgv-leading, 2rem);",
  },
  {
    source: "md:text-4xl",
    scopedClass: "ndmgv-tw-md-text-4xl",
    media: "768px",
    declarations:
      "font-size: 2.25rem; line-height: var(--ndmgv-leading, 2.5rem);",
  },

  // Responsive lg (min-width: 1024px)
  {
    source: "lg:grid-cols-4",
    scopedClass: "ndmgv-tw-lg-grid-cols-4",
    media: "1024px",
    declarations: "grid-template-columns: repeat(4, minmax(0, 1fr));",
  },
  {
    source: "lg:text-xl",
    scopedClass: "ndmgv-tw-lg-text-xl",
    media: "1024px",
    declarations:
      "font-size: 1.25rem; line-height: var(--ndmgv-leading, 1.75rem);",
  },
  {
    source: "lg:text-[25px]",
    scopedClass: "ndmgv-tw-lg-text-25px",
    media: "1024px",
    declarations: "font-size: 25px;",
  },
];

export const LEGACY_TAILWIND_CLASSES: readonly string[] =
  LEGACY_TAILWIND_RULES.map((rule) => rule.source);

const RULES_BY_SOURCE = new Map<string, LegacyTailwindRule>(
  LEGACY_TAILWIND_RULES.map((rule) => [rule.source, rule]),
);

const RULES_BY_SCOPED_CLASS = new Map<string, LegacyTailwindRule>(
  LEGACY_TAILWIND_RULES.map((rule) => [rule.scopedClass, rule]),
);

const GROUPING_AT_RULE_REGEX = /^@(?:media|supports|layer|container|scope)\b/i;
const CLASS_SELECTOR_REGEX = /\.([A-Za-z_-][A-Za-z0-9_-]*)/g;
const CSS_NOISE_REGEX =
  /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\((?:\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^)"'\s]+)\s*)?\)/gi;

const TAILWIND_VARIANT_REGEX =
  /^(?:sm|md|lg|xl|2xl|hover|focus|focus-visible|active|disabled|dark|group-hover|peer-hover|first|last|odd|even):.+$/;
const TAILWIND_ARBITRARY_REGEX = /^[a-z][a-z0-9-]*-\[[^\]]+\]$/;
const TAILWIND_PREFIX_REGEX =
  /^(?:bg|text|border|ring|outline|divide|from|via|to|fill|stroke|p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|space-x|space-y|gap|gap-x|gap-y|w|h|size|min-w|max-w|min-h|max-h|grid-cols|grid-rows|col-span|row-span|flex|basis|grow|shrink|order|items|justify|content|self|place-items|place-content|rounded|shadow|opacity|z|inset|top|right|bottom|left|translate-x|translate-y|scale|rotate|skew-x|skew-y|duration|delay|ease|transition|animate|font|leading|tracking|decoration|underline-offset|indent|align|whitespace|break|line-clamp|list|object|aspect|overflow|overscroll|cursor|select|pointer-events|sr|not-sr|columns|break-after|break-before|break-inside|box|float|clear|isolation)-.+$/;
const TAILWIND_STANDALONE_REGEX =
  /^(?:block|inline-block|inline|flex|inline-flex|grid|inline-grid|table|hidden|container|static|fixed|absolute|relative|sticky|visible|invisible|collapse|italic|not-italic|underline|overline|line-through|no-underline|uppercase|lowercase|capitalize|normal-case|truncate|antialiased|subpixel-antialiased|border|rounded|shadow|transition|transform|filter|backdrop-filter|resize|appearance-none|sr-only)$/;

const RAW_TEXT_TAGS = new Set(["style", "script", "pre", "textarea"]);
const OPEN_TAG_NAME_REGEX = /^<([A-Za-z][A-Za-z0-9:-]*)(?=[\s/>]|$)/;

/**
 * Strips comments, quoted strings, and `url(...)` in a single non-backtracking
 * left-to-right pass so strings containing `/*` or `url(...)` cannot corrupt
 * downstream selector extraction.
 */
function stripCssNonSelectorNoise(css: string): string {
  return css.replace(CSS_NOISE_REGEX, (match) => {
    if (match.startsWith("/*")) return " ";
    if (match.startsWith('"') || match.startsWith("'")) return '""';
    return "url()";
  });
}

function addSelectorClasses(selectorText: string, target: Set<string>): void {
  for (const match of selectorText.matchAll(CLASS_SELECTOR_REGEX)) {
    if (match[1]) target.add(match[1]);
  }
}

function handleCssBlockOpen(
  buffer: string,
  blockStack: ("at-rule" | "rule")[],
  target: Set<string>,
): void {
  if (blockStack.at(-1) === "rule") {
    blockStack.push("rule");
    return;
  }

  const trimmed = buffer.trimStart();
  if (trimmed.startsWith("@")) {
    blockStack.push(GROUPING_AT_RULE_REGEX.test(trimmed) ? "at-rule" : "rule");
    return;
  }

  addSelectorClasses(buffer, target);
  blockStack.push("rule");
}

function collectClassSelectorsFromCss(css: string, target: Set<string>): void {
  const cleaned = stripCssNonSelectorNoise(css);
  const blockStack: ("at-rule" | "rule")[] = [];
  let buffer = "";

  for (const ch of cleaned) {
    if (ch === "{") {
      handleCssBlockOpen(buffer, blockStack, target);
      buffer = "";
    } else if (ch === "}") {
      blockStack.pop();
      buffer = "";
    } else if (ch === ";") {
      buffer = "";
    } else {
      buffer += ch;
    }
  }
}

/**
 * Reports whether an unmapped class token matches a Tailwind utility shape
 * rather than a custom author semantic class name.
 */
function isLikelyTailwindUtility(token: string): boolean {
  if (token.startsWith(MIGRATED_CLASS_PREFIX) || RULES_BY_SOURCE.has(token)) {
    return false;
  }
  return (
    TAILWIND_VARIANT_REGEX.test(token) ||
    TAILWIND_ARBITRARY_REGEX.test(token) ||
    TAILWIND_PREFIX_REGEX.test(token) ||
    TAILWIND_STANDALONE_REGEX.test(token)
  );
}

interface RewriteState {
  authorDefinedClasses: ReadonlySet<string>;
  migratedClasses: Set<string>;
  unmappedClasses: Set<string>;
  activeScopedClasses: Set<string>;
}

interface ParsedHtmlAttribute {
  nameLower: string;
  hasValue: boolean;
  quoted: boolean;
  valueStart: number;
  valueEnd: number;
  nextIndex: number;
}

function isAsciiWhitespace(ch: string | undefined): boolean {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r";
}

function asQuoteChar(ch: string | undefined): '"' | "'" | null {
  return ch === '"' || ch === "'" ? ch : null;
}

function skipAsciiWhitespace(text: string, index: number): number {
  let pos = index;
  while (pos < text.length && isAsciiWhitespace(text[pos])) {
    pos += 1;
  }
  return pos;
}

function readAttributeNameEnd(tag: string, start: number): number {
  let pos = start;
  while (pos < tag.length) {
    const ch = tag[pos];
    if (isAsciiWhitespace(ch) || ch === "=" || ch === "/" || ch === ">") break;
    pos += 1;
  }
  return pos;
}

function readAttributeValue(
  tag: string,
  afterEquals: number,
): {
  quoted: boolean;
  valueStart: number;
  valueEnd: number;
  nextIndex: number;
} {
  const start = skipAsciiWhitespace(tag, afterEquals);
  const quote = asQuoteChar(tag[start]);
  if (quote) {
    const closeIdx = tag.indexOf(quote, start + 1);
    const valueEnd = closeIdx === -1 ? tag.length : closeIdx;
    const nextIndex = closeIdx === -1 ? tag.length : closeIdx + 1;
    return { quoted: true, valueStart: start + 1, valueEnd, nextIndex };
  }

  let end = start;
  while (end < tag.length) {
    const ch = tag[end];
    if (isAsciiWhitespace(ch) || ch === ">") break;
    end += 1;
  }
  return { quoted: false, valueStart: start, valueEnd: end, nextIndex: end };
}

/**
 * Parses the next HTML attribute inside an opening tag starting at `index`.
 * Follows HTML5 attribute-state rules so quoted values (including strings
 * containing `class="..."`) are skipped atomically while stray quotes on
 * malformed boolean attributes do not swallow subsequent `class` attributes.
 */
function parseNextHtmlAttribute(
  tag: string,
  index: number,
): ParsedHtmlAttribute | null {
  let pos = skipAsciiWhitespace(tag, index);
  while (pos < tag.length && tag[pos] === "/") {
    pos = skipAsciiWhitespace(tag, pos + 1);
  }
  if (pos >= tag.length || tag[pos] === ">") return null;

  const nameEnd = readAttributeNameEnd(tag, pos);
  if (nameEnd === pos) return null;

  const nameLower = tag.slice(pos, nameEnd).toLowerCase();
  const afterName = skipAsciiWhitespace(tag, nameEnd);
  if (tag[afterName] !== "=") {
    return {
      nameLower,
      hasValue: false,
      quoted: false,
      valueStart: nameEnd,
      valueEnd: nameEnd,
      nextIndex: nameEnd,
    };
  }

  const val = readAttributeValue(tag, afterName + 1);
  return { nameLower, hasValue: true, ...val };
}

function getTagAttributesStart(tag: string): number {
  const match = tag.match(OPEN_TAG_NAME_REGEX);
  return match ? match[0].length : tag.length;
}

function hasMigratedStyleAttribute(openTag: string): boolean {
  let pos = getTagAttributesStart(openTag);
  while (pos < openTag.length) {
    const attr = parseNextHtmlAttribute(openTag, pos);
    if (!attr) break;
    if (
      attr.nameLower === "data-legacy-migrated" &&
      attr.hasValue &&
      openTag.slice(attr.valueStart, attr.valueEnd).trim().toLowerCase() ===
        "true"
    ) {
      return true;
    }
    pos = attr.nextIndex;
  }
  return false;
}

function rewriteClassTokenList(
  rawValue: string,
  state: RewriteState,
): string | null {
  const tokens = rawValue.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  let attrChanged = false;
  const rewrittenTokens = tokens.map((token) => {
    const mappedRule = RULES_BY_SOURCE.get(token);
    if (mappedRule && !state.authorDefinedClasses.has(token)) {
      state.migratedClasses.add(token);
      state.activeScopedClasses.add(mappedRule.scopedClass);
      attrChanged = true;
      return mappedRule.scopedClass;
    }

    if (RULES_BY_SCOPED_CLASS.has(token)) {
      state.activeScopedClasses.add(token);
      return token;
    }

    if (
      !state.authorDefinedClasses.has(token) &&
      isLikelyTailwindUtility(token)
    ) {
      state.unmappedClasses.add(token);
    }
    return token;
  });

  return attrChanged ? rewrittenTokens.join(" ") : null;
}

/**
 * Rewrites migrated Tailwind tokens inside parsed `class` attributes of a
 * single HTML opening tag without touching `class="..."` substrings inside
 * other attribute values (such as `alt` or `data-*`).
 */
function rewriteClassAttributesInTag(tag: string, state: RewriteState): string {
  const chunks: string[] = [];
  let lastEmitted = 0;
  let pos = getTagAttributesStart(tag);

  while (pos < tag.length) {
    const attr = parseNextHtmlAttribute(tag, pos);
    if (!attr) break;
    pos = attr.nextIndex;

    if (attr.nameLower !== "class" || !attr.hasValue || !attr.quoted) continue;
    const rawValue = tag.slice(attr.valueStart, attr.valueEnd);
    const rewritten = rewriteClassTokenList(rawValue, state);
    if (rewritten === null) continue;

    chunks.push(tag.slice(lastEmitted, attr.valueStart), rewritten);
    lastEmitted = attr.valueEnd;
  }

  if (lastEmitted === 0) return tag;
  chunks.push(tag.slice(lastEmitted));
  return chunks.join("");
}

function findFencedCodeBlockEnd(
  body: string,
  startIndex: number,
): number | null {
  const lineEnd = body.indexOf("\n", startIndex);
  const firstLine =
    lineEnd === -1 ? body.slice(startIndex) : body.slice(startIndex, lineEnd);
  const openMatch = firstLine.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  const marker = openMatch?.[1];
  const info = openMatch?.[2] ?? "";
  if (!marker || (marker[0] === "`" && info.includes("`"))) return null;

  const fenceChar = marker[0] ?? "`";
  const fenceLen = marker.length;
  const closeRegex = new RegExp(
    `^ {0,3}${fenceChar}{${fenceLen},}[ \\t]*\\r?$`,
  );

  let cursor = lineEnd === -1 ? body.length : lineEnd + 1;
  while (cursor < body.length) {
    const nextNewline = body.indexOf("\n", cursor);
    const line =
      nextNewline === -1 ? body.slice(cursor) : body.slice(cursor, nextNewline);
    const nextCursor = nextNewline === -1 ? body.length : nextNewline + 1;
    if (closeRegex.test(line)) return nextCursor;
    cursor = nextCursor;
  }
  return body.length;
}

function findInlineCodeSpanEnd(body: string, startIndex: number): number {
  let tickCount = 0;
  while (body[startIndex + tickCount] === "`") {
    tickCount += 1;
  }

  let cursor = startIndex + tickCount;
  while (cursor < body.length) {
    if (body[cursor] === "\n" && body[cursor + 1] === "\n") {
      // Unclosed backticks do not span across paragraph breaks.
      return startIndex + tickCount;
    }
    if (body[cursor] === "`") {
      let run = 0;
      while (body[cursor + run] === "`") {
        run += 1;
      }
      if (run === tickCount) return cursor + run;
      cursor += run;
      continue;
    }
    cursor += 1;
  }
  return startIndex + tickCount;
}

/**
 * Finds the end of an HTML opening tag following HTML5 attribute tokenization:
 * quotes only enter quoted-value mode immediately after `=` (ignoring stray
 * quotes left in malformed attribute names).
 */
function findHtmlTagEnd(body: string, startIndex: number): number {
  let quote: '"' | "'" | null = null;
  let expectingValue = false;

  for (let i = startIndex + 1; i < body.length; i += 1) {
    const ch = body[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === ">") return i + 1;
    if (ch === "=") {
      expectingValue = true;
    } else if (expectingValue && !isAsciiWhitespace(ch)) {
      quote = asQuoteChar(ch);
      expectingValue = false;
    }
  }
  return -1;
}

function findRawTextElementBounds(
  body: string,
  tagName: string,
  afterOpenTagIndex: number,
): { contentEnd: number; elementEnd: number } {
  const closeRegex = new RegExp(`</${tagName}\\s*>`, "gi");
  closeRegex.lastIndex = afterOpenTagIndex;
  const match = closeRegex.exec(body);
  if (!match) return { contentEnd: body.length, elementEnd: body.length };
  return { contentEnd: match.index, elementEnd: match.index + match[0].length };
}

type MarkdownHtmlToken =
  | { kind: "passthrough"; start: number; end: number }
  | { kind: "open-tag"; start: number; end: number; tagNameLower: string }
  | {
      kind: "raw-text";
      start: number;
      openTagEnd: number;
      contentEnd: number;
      end: number;
      tagNameLower: string;
    };

function readHtmlToken(body: string, index: number): MarkdownHtmlToken {
  if (body.startsWith("<!--", index)) {
    const endComment = body.indexOf("-->", index + 4);
    const end = endComment === -1 ? body.length : endComment + 3;
    return { kind: "passthrough", start: index, end };
  }

  const tagNameMatch = body.slice(index).match(OPEN_TAG_NAME_REGEX);
  if (!tagNameMatch?.[1]) {
    return { kind: "passthrough", start: index, end: index + 1 };
  }

  const tagEnd = findHtmlTagEnd(body, index);
  if (tagEnd === -1) {
    return { kind: "passthrough", start: index, end: index + 1 };
  }

  const tagNameLower = tagNameMatch[1].toLowerCase();
  const openTag = body.slice(index, tagEnd);
  if (RAW_TEXT_TAGS.has(tagNameLower) && !openTag.endsWith("/>")) {
    const { contentEnd, elementEnd } = findRawTextElementBounds(
      body,
      tagNameLower,
      tagEnd,
    );
    return {
      kind: "raw-text",
      start: index,
      openTagEnd: tagEnd,
      contentEnd,
      end: elementEnd,
      tagNameLower,
    };
  }

  return { kind: "open-tag", start: index, end: tagEnd, tagNameLower };
}

function findNextSpecialChar(body: string, fromIndex: number): number {
  for (let i = fromIndex; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === "<" || ch === "`" || ch === "\n") {
      return ch === "\n" ? i + 1 : i;
    }
  }
  return body.length;
}

/**
 * Advances one token through markdown/raw HTML while skipping fenced code
 * blocks, inline code spans, and HTML comments as opaque passthrough chunks.
 */
function nextMarkdownHtmlToken(body: string, index: number): MarkdownHtmlToken {
  const atLineStart = index === 0 || body[index - 1] === "\n";
  if (atLineStart) {
    const fenceEnd = findFencedCodeBlockEnd(body, index);
    if (fenceEnd !== null) {
      return { kind: "passthrough", start: index, end: fenceEnd };
    }
  }

  const ch = body[index];
  if (ch === "\n") {
    return { kind: "passthrough", start: index, end: index + 1 };
  }
  if (ch === "`") {
    return {
      kind: "passthrough",
      start: index,
      end: findInlineCodeSpanEnd(body, index),
    };
  }
  if (ch === "<") {
    return readHtmlToken(body, index);
  }
  return {
    kind: "passthrough",
    start: index,
    end: findNextSpecialChar(body, index + 1),
  };
}

/**
 * Collects class names already styled by real author `<style>` blocks,
 * ignoring `<style>` snippets inside fenced code blocks, inline code spans,
 * HTML comments, or blocks previously injected by this migrator.
 */
function extractAuthorDefinedClasses(body: string): Set<string> {
  const defined = new Set<string>();
  let index = 0;

  while (index < body.length) {
    const token = nextMarkdownHtmlToken(body, index);
    index = token.end;
    if (token.kind !== "raw-text" || token.tagNameLower !== "style") continue;

    const openTag = body.slice(token.start, token.openTagEnd);
    if (hasMigratedStyleAttribute(openTag)) continue;

    const css = body.slice(token.openTagEnd, token.contentEnd);
    collectClassSelectorsFromCss(css, defined);
  }

  return defined;
}

interface TextSpan {
  start: number;
  end: number;
}

/**
 * Rewrites HTML opening tags while skipping fenced code blocks, inline code
 * spans, HTML comments, and raw-text elements, and records the output span of
 * any real `<style data-legacy-migrated="true">` block for in-place updates.
 */
function rewriteHtmlClasses(
  body: string,
  state: RewriteState,
): { rewrittenHtml: string; migratedStyleSpan: TextSpan | null } {
  const output: string[] = [];
  let outputLength = 0;
  let migratedStyleSpan: TextSpan | null = null;
  let index = 0;

  while (index < body.length) {
    const token = nextMarkdownHtmlToken(body, index);
    index = token.end;

    const rawChunk = body.slice(token.start, token.end);
    const nextChunk =
      token.kind === "open-tag"
        ? rewriteClassAttributesInTag(rawChunk, state)
        : rawChunk;

    if (
      migratedStyleSpan === null &&
      token.kind === "raw-text" &&
      token.tagNameLower === "style" &&
      hasMigratedStyleAttribute(body.slice(token.start, token.openTagEnd))
    ) {
      migratedStyleSpan = {
        start: outputLength,
        end: outputLength + nextChunk.length,
      };
    }

    output.push(nextChunk);
    outputLength += nextChunk.length;
  }

  return { rewrittenHtml: output.join(""), migratedStyleSpan };
}

/**
 * Builds the self-contained `<style data-legacy-migrated="true">` block
 * containing only the CSS rules required by `scopedClasses`, ordered for
 * mobile-first cascade fidelity and with zero blank lines inside `<style>`.
 */
function buildMigratedStyleBlock(scopedClasses: ReadonlySet<string>): string {
  const baseRules: string[] = [];
  const mediaBuckets = new Map<MediaBreakpoint, string[]>();

  const pushMediaRule = (media: MediaBreakpoint, line: string) => {
    const bucket = mediaBuckets.get(media);
    if (bucket) {
      bucket.push(line);
    } else {
      mediaBuckets.set(media, [line]);
    }
  };

  for (const rule of LEGACY_TAILWIND_RULES) {
    if (!scopedClasses.has(rule.scopedClass)) continue;
    const selector = `.${rule.scopedClass}${rule.selectorSuffix ?? ""}`;
    if (rule.media) {
      pushMediaRule(rule.media, `  ${selector} { ${rule.declarations} }`);
    } else {
      baseRules.push(`${selector} { ${rule.declarations} }`);
    }

    if (rule.extraMedia) {
      for (const extra of rule.extraMedia) {
        pushMediaRule(
          extra.media,
          `  .${rule.scopedClass} { ${extra.declarations} }`,
        );
      }
    }
  }

  const lines: string[] = [
    `<style ${MIGRATED_STYLE_ATTR}>`,
    MIGRATED_STYLE_MARKER,
    ...baseRules,
  ];

  for (const breakpoint of MEDIA_BREAKPOINT_ORDER) {
    const bucket = mediaBuckets.get(breakpoint);
    if (!bucket || bucket.length === 0) continue;
    lines.push(`@media (min-width: ${breakpoint}) {`);
    lines.push(...bucket);
    lines.push("}");
  }

  lines.push("</style>");
  return lines.join("\n");
}

function upsertMigratedStyleBlock(
  body: string,
  styleBlock: string,
  migratedStyleSpan: TextSpan | null,
): string {
  if (migratedStyleSpan !== null) {
    return `${body.slice(0, migratedStyleSpan.start)}${styleBlock}${body.slice(migratedStyleSpan.end)}`;
  }
  return `${styleBlock}\n\n${body}`;
}

/**
 * Migrates audited legacy Tailwind utility classes inside raw HTML markdown
 * content to scoped `ndmgv-tw-*` classes backed by an injected self-contained
 * `<style data-legacy-migrated="true">` block.
 *
 * Author-defined classes from existing `<style>` blocks, fenced code blocks,
 * inline code spans, HTML comments, and plain markdown prose are preserved
 * untouched. Running this function again on its output returns `changed: false`.
 *
 * @param body - Raw markdown post body string.
 * @returns Migration status, rewritten body, migrated Tailwind class names, and
 *   any unmapped Tailwind-looking classes found in HTML attributes.
 */
export function migrateLegacyMarkdownTailwind(
  body: string,
): LegacyMarkdownTailwindMigrationResult {
  if (!body) {
    return { changed: false, body, migratedClasses: [], unmappedClasses: [] };
  }

  const state: RewriteState = {
    authorDefinedClasses: extractAuthorDefinedClasses(body),
    migratedClasses: new Set<string>(),
    unmappedClasses: new Set<string>(),
    activeScopedClasses: new Set<string>(),
  };

  const { rewrittenHtml, migratedStyleSpan } = rewriteHtmlClasses(body, state);
  const migratedClasses = Array.from(state.migratedClasses).sort();
  const unmappedClasses = Array.from(state.unmappedClasses).sort();

  if (migratedClasses.length === 0) {
    return {
      changed: false,
      body,
      migratedClasses,
      unmappedClasses,
    };
  }

  const styleBlock = buildMigratedStyleBlock(state.activeScopedClasses);
  const nextBody = upsertMigratedStyleBlock(
    rewrittenHtml,
    styleBlock,
    migratedStyleSpan,
  );

  return {
    changed: nextBody !== body,
    body: nextBody,
    migratedClasses,
    unmappedClasses,
  };
}
