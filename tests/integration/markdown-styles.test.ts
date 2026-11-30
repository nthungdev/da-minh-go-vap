import assert from "node:assert/strict";
import fs from "node:fs";
import * as nodeModule from "node:module";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import tailwindcss from "@tailwindcss/postcss";
import postcss, { type Rule } from "postcss";
import { type ComponentType, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { preserveMarkdownWhitespace } from "../../src/utils/markdown-whitespace.ts";

interface ResolveContext {
  parentURL?: string;
}

interface ResolveResult {
  url: string;
  shortCircuit?: boolean;
}

interface LoadResult {
  format: string;
  source: string;
  shortCircuit?: boolean;
}

type RegisterHooksFn = (hooks: {
  resolve: (
    specifier: string,
    context: ResolveContext,
    nextResolve: (specifier: string, context: ResolveContext) => ResolveResult,
  ) => ResolveResult;
  load: (
    url: string,
    context: Record<string, unknown>,
    nextLoad: (url: string, context: Record<string, unknown>) => LoadResult,
  ) => LoadResult;
}) => { deregister: () => void };

const registerHooks = (
  nodeModule as unknown as { registerHooks: RegisterHooksFn }
).registerHooks;

const WORKSPACE_ROOT = process.cwd();
const GLOBALS_CSS_PATH = path.resolve(
  WORKSPACE_ROOT,
  "src/app/(app)/globals.css",
);
const MARKDOWN_SAFELIST_PATH = path.resolve(
  WORKSPACE_ROOT,
  "src/app/(app)/markdown-safelist.css",
);

function resolveWorkspaceTarget(
  baseDir: string,
  specifier: string,
): string | null {
  const target = path.resolve(baseDir, specifier);
  for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const candidate = `${target}${ext}`;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

const hookHandle = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const resolved = resolveWorkspaceTarget(
        path.join(WORKSPACE_ROOT, "src"),
        specifier.slice(2),
      );
      if (resolved) {
        return nextResolve(pathToFileURL(resolved).href, context);
      }
    }

    if (
      specifier.startsWith(".") &&
      context.parentURL?.startsWith("file://") &&
      !context.parentURL.includes("/node_modules/")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const resolved = resolveWorkspaceTarget(parentDir, specifier);
      if (resolved) {
        return nextResolve(pathToFileURL(resolved).href, context);
      }
    }

    if (
      specifier === "next/image" ||
      specifier === "next/link" ||
      specifier === "next-intl"
    ) {
      return { url: `stub:${specifier}`, shortCircuit: true };
    }

    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("stub:")) {
      const mod = url.slice("stub:".length);
      if (mod === "next-intl") {
        return {
          format: "module",
          source:
            'export const useLocale = () => "vi"; export const useTranslations = () => (key) => key;',
          shortCircuit: true,
        };
      }
      return {
        format: "module",
        source: "export default function Stub() { return null; }",
        shortCircuit: true,
      };
    }

    if (url.endsWith(".tsx")) {
      const filePath = fileURLToPath(url);
      const source = fs.readFileSync(filePath, "utf8");
      const transpiled = ts.transpileModule(source, {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          jsx: ts.JsxEmit.ReactJSX,
          target: ts.ScriptTarget.ES2022,
        },
      });
      return {
        format: "module",
        source: transpiled.outputText,
        shortCircuit: true,
      };
    }

    return nextLoad(url, context);
  },
});

after(() => {
  hookHandle.deregister();
});

const { default: AppMarkdown } = await import(
  "../../src/components/app-markdown.tsx"
);

function renderAppMarkdown(content: string): string {
  const Component = AppMarkdown as ComponentType<{ locale?: string }>;
  return renderToStaticMarkup(
    createElement(Component, { locale: "vi" }, content),
  );
}

interface ResolvedMarkdownRule {
  selectors: string[];
  declarations: Record<string, string>;
}

/** Splits a CSS selector list on top-level commas, ignoring commas inside parentheses. */
function splitTopLevelSelectors(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of selector) {
    if (ch === "(") depth += 1;
    else if (ch === ")" && depth > 0) depth -= 1;

    if (ch === "," && depth === 0) {
      const trimmed = current.replace(/\s+/g, " ").trim();
      if (trimmed) parts.push(trimmed);
      current = "";
    } else {
      current += ch;
    }
  }
  const tail = current.replace(/\s+/g, " ").trim();
  if (tail) parts.push(tail);
  return parts;
}

function combineSelectorPair(parentSel: string, branch: string): string {
  if (!parentSel) return branch;
  if (branch.includes("&")) return branch.replace(/&/g, parentSel);
  return `${parentSel} ${branch}`;
}

/** Resolves a nested CSS rule's selector list relative to its `.markdown` parent chain. */
function resolveNestedSelectors(rule: Rule): string[] {
  const chain: string[] = [];
  let cursor: Rule | undefined = rule;
  while (cursor) {
    chain.unshift(cursor.selector);
    cursor =
      cursor.parent?.type === "rule" ? (cursor.parent as Rule) : undefined;
  }

  let active = [""];
  for (const rawSelector of chain) {
    const branches = splitTopLevelSelectors(rawSelector);
    active = active.flatMap((parentSel) =>
      branches.map((branch) => combineSelectorPair(parentSel, branch)),
    );
  }
  return active;
}

function getDeclarations(rule: Rule): Record<string, string> {
  const declarations: Record<string, string> = {};
  rule.walkDecls((decl) => {
    // Only record declarations owned directly by this rule, not nested child rules.
    if (decl.parent === rule) {
      declarations[decl.prop] = decl.value;
    }
  });
  return declarations;
}

/** Extracts unescaped class selector names from compiled Tailwind CSS. */
function extractEmittedClasses(css: string): Set<string> {
  const emitted = new Set<string>();
  const classSelectorPattern =
    /\.((?:\\[0-9a-fA-F]{1,6}\s?|\\.|[a-zA-Z0-9_-])+)/g;
  for (const match of css.matchAll(classSelectorPattern)) {
    const rawName = match[1];
    if (!rawName) continue;
    emitted.add(rawName.replace(/\\([^0-9a-fA-F])/g, "$1"));
  }
  return emitted;
}

/** Reads all class tokens declared inside `@source inline("...")` rules. */
function readSafelistedClasses(safelistPath: string): string[] {
  const source = fs.readFileSync(safelistPath, "utf8");
  const tokens: string[] = [];
  for (const match of source.matchAll(/@source\s+inline\("([^"]+)"\)/g)) {
    const body = match[1] ?? "";
    for (const token of body.split(/\s+/)) {
      if (token) tokens.push(token);
    }
  }
  return tokens;
}

async function compileGlobalsCss(): Promise<{
  themeVars: Record<string, string>;
  markdownDeclarations: Record<string, string>;
  markdownRules: ResolvedMarkdownRule[];
  emittedClasses: Set<string>;
}> {
  const sourceCss = fs.readFileSync(GLOBALS_CSS_PATH, "utf8");
  const result = await postcss([tailwindcss()]).process(sourceCss, {
    from: GLOBALS_CSS_PATH,
  });
  const root = postcss.parse(result.css);

  const themeVars: Record<string, string> = {};
  const markdownDeclarations: Record<string, string> = {};
  const markdownRules: ResolvedMarkdownRule[] = [];

  root.walkRules((rule) => {
    if (rule.selector === ":root, :host" || rule.selector === ":root") {
      Object.assign(themeVars, getDeclarations(rule));
    }
    if (rule.selector === ".markdown") {
      Object.assign(markdownDeclarations, getDeclarations(rule));
      rule.walkRules((child) => {
        markdownRules.push({
          selectors: resolveNestedSelectors(child),
          declarations: getDeclarations(child),
        });
      });
    }
  });

  assert.ok(
    markdownRules.length > 0,
    "expected compiled CSS to contain nested .markdown rules",
  );

  return {
    themeVars,
    markdownDeclarations,
    markdownRules,
    emittedClasses: extractEmittedClasses(result.css),
  };
}

function findRuleMatching(
  rules: ResolvedMarkdownRule[],
  predicate: (
    selectors: string[],
    declarations: Record<string, string>,
  ) => boolean,
  label: string,
): ResolvedMarkdownRule {
  const match = rules.find((entry) =>
    predicate(entry.selectors, entry.declarations),
  );
  assert.ok(match, `expected compiled .markdown rule for ${label}`);
  return match;
}

const compiledCssPromise = compileGlobalsCss();

test("all compiled .markdown nested selectors remain scoped under .markdown", async () => {
  const { markdownRules } = await compiledCssPromise;
  for (const entry of markdownRules) {
    for (const selector of entry.selectors) {
      assert.ok(
        /^(?:\.markdown(?:$|[.:[\s>+~])|:where\(\.markdown\b)/.test(selector),
        `expected selector "${selector}" to stay scoped under .markdown`,
      );
    }
  }
});

test("compiled .markdown avoids overflow-x clipping and clamps wide media embeds", async () => {
  const { markdownDeclarations, markdownRules } = await compiledCssPromise;

  assert.equal(markdownDeclarations["max-width"], "100%");
  assert.equal(
    markdownDeclarations["overflow-wrap"],
    "break-word",
    "expected .markdown to wrap unbroken URLs and long tokens on narrow viewports",
  );
  assert.notEqual(
    markdownDeclarations["overflow-x"],
    "clip",
    "expected .markdown not to clip horizontal popovers and tooltips",
  );
  assert.notEqual(
    markdownDeclarations["overflow-x"],
    "hidden",
    "expected .markdown not to hide horizontal popovers and tooltips",
  );
  assert.notEqual(markdownDeclarations.overflow, "clip");
  assert.notEqual(markdownDeclarations.overflow, "hidden");

  const mediaClampRule = findRuleMatching(
    markdownRules,
    (selectors, decls) =>
      decls["max-width"] === "100%" &&
      selectors.some(
        (s) =>
          s.includes("label") &&
          s.includes("figure") &&
          s.includes("picture") &&
          s.includes("iframe") &&
          s.includes("video") &&
          s.includes("svg"),
      ),
    "clamping label, figure, picture, iframe, video, and svg to max-width: 100%",
  );
  assert.equal(mediaClampRule.declarations["max-width"], "100%");
});

test("compiled CSS styles .markdown h1 and h2 with non-prose scoping and footnote exclusion", async () => {
  const { themeVars, markdownRules } = await compiledCssPromise;

  assert.equal(themeVars["--color-secondary-700"], "#c2410c");
  assert.equal(themeVars["--color-secondary"], "var(--color-secondary-700)");
  assert.equal(themeVars["--color-chill-800"], "#0b6f7f");
  assert.equal(themeVars["--color-primary"], "var(--color-chill-800)");

  const headingMarginRule = findRuleMatching(
    markdownRules,
    (selectors, decls) =>
      Boolean(decls["margin-top"] && decls["margin-bottom"]) &&
      selectors.some(
        (s) =>
          s.includes(".markdown:where(:not(.prose))") &&
          s.includes("h1") &&
          s.includes("#footnote-label") &&
          s.includes("#user-content-footnote-label"),
      ),
    "non-prose heading margins excluding footnote labels",
  );
  assert.ok(headingMarginRule.declarations["margin-top"]);
  assert.ok(headingMarginRule.declarations["margin-bottom"]);

  const h1Rule = findRuleMatching(
    markdownRules,
    (selectors, decls) =>
      decls.color === "var(--color-secondary)" &&
      selectors.some(
        (s) => s.includes(".markdown:where(:not(.prose))") && /\bh1\b/.test(s),
      ),
    "non-prose h1 color and size",
  );
  assert.equal(h1Rule.declarations.color, "var(--color-secondary)");
  assert.equal(h1Rule.declarations["font-size"], "var(--text-3xl)");

  const h2Rule = findRuleMatching(
    markdownRules,
    (selectors, decls) =>
      decls.color === "var(--color-primary)" &&
      selectors.some(
        (s) =>
          s.includes(".markdown:where(:not(.prose))") &&
          /\bh2\b/.test(s) &&
          s.includes("#footnote-label") &&
          s.includes("#user-content-footnote-label"),
      ),
    "non-prose h2 color and size excluding footnote labels",
  );
  assert.equal(h2Rule.declarations.color, "var(--color-primary)");
  assert.equal(h2Rule.declarations["font-size"], "var(--text-2xl)");
});

test("compiled CSS styles .markdown non-prose blockquote, blockquote.quote, and footer", async () => {
  const { themeVars, markdownRules } = await compiledCssPromise;

  assert.equal(themeVars["--text-sm"], "0.875rem");
  assert.ok(themeVars["--radius"]);
  assert.equal(themeVars["--color-callout-bg"], "#eefcfc");
  assert.equal(themeVars["--color-callout-border"], "#5bbac0");
  assert.equal(themeVars["--color-callout-text"], "#007a8b");

  const quoteRule = findRuleMatching(
    markdownRules,
    (selectors, decls) =>
      decls["background-color"] === "var(--color-callout-bg)" &&
      selectors.some(
        (s) =>
          s.includes(".markdown:where(:not(.prose))") &&
          s.includes("blockquote:not([class])"),
      ) &&
      selectors.some(
        (s) =>
          s.startsWith(".markdown ") &&
          s.includes("blockquote") &&
          s.includes(".quote"),
      ),
    "non-prose classless blockquote and .markdown .quote card styles",
  );
  assert.equal(
    quoteRule.declarations["background-color"],
    "var(--color-callout-bg)",
  );
  assert.equal(
    quoteRule.declarations["border-color"],
    "var(--color-callout-border)",
  );
  assert.equal(quoteRule.declarations["border-left-width"], "4px");
  assert.equal(quoteRule.declarations["border-radius"], "var(--radius)");
  assert.equal(quoteRule.declarations.color, "var(--color-callout-text)");
  assert.equal(quoteRule.declarations["font-style"], "italic");

  const quotePseudoRule = findRuleMatching(
    markdownRules,
    (selectors, decls) =>
      decls.content === "none" &&
      selectors.some((s) => s.includes(".quote") && s.includes("::before")) &&
      selectors.some((s) => s.includes(".quote") && s.includes("::after")),
    ".quote decorative pseudo-element reset",
  );
  assert.equal(quotePseudoRule.declarations.content, "none");

  const footerRule = findRuleMatching(
    markdownRules,
    (selectors, decls) =>
      decls["text-align"] === "right" &&
      selectors.some(
        (s) =>
          s.includes(".markdown:where(:not(.prose))") &&
          s.includes("blockquote:not([class])") &&
          s.includes("footer"),
      ) &&
      selectors.some(
        (s) =>
          s.startsWith(".markdown ") &&
          s.includes(".quote") &&
          s.includes("footer"),
      ),
    "blockquote and .quote footer attribution alignment",
  );
  assert.equal(footerRule.declarations["text-align"], "right");
  assert.equal(footerRule.declarations["font-size"], "var(--text-sm)");
  assert.ok(footerRule.declarations["margin-top"]);
});

test("compiled CSS emits every legacy raw-HTML markdown Tailwind class from markdown-safelist.css", async () => {
  const { emittedClasses } = await compiledCssPromise;
  const safelisted = readSafelistedClasses(MARKDOWN_SAFELIST_PATH);

  assert.equal(
    safelisted.length,
    88,
    "expected all 88 audited production HTML Tailwind classes in markdown-safelist.css",
  );

  // Explicit guard for classes previously purged by storefront token migrations
  const criticalLegacyClasses = [
    "gap-8",
    "text-gray-500",
    "duration-300",
    "text-gray-700",
    "p-8",
    "space-y-10",
    "lg:text-xl",
    "bg-gray-50",
    "border-blue-500",
    "mb-12",
    "lg:text-[25px]",
    "md:grid-cols-1",
    "md:text-4xl",
    "basis-[30%]",
    "basis-[70%]",
    "max-h-72",
    "h-80",
    "min-w-[250px]",
    "h-[300px]",
    "text-blue-600",
    "my-8",
    "aspect-[4/3]",
  ];
  for (const className of criticalLegacyClasses) {
    assert.ok(
      safelisted.includes(className),
      `expected "${className}" in markdown-safelist.css`,
    );
  }

  const missing = safelisted.filter(
    (className) => !emittedClasses.has(className),
  );
  assert.deepEqual(
    missing,
    [],
    `expected compiled globals.css to emit all safelisted classes; missing: ${missing.join(", ")}`,
  );
});

test("AppMarkdown renders h1, h2, and standard markdown blockquote inside .markdown", () => {
  const markdown = [
    "# Heading 1",
    "",
    "## Heading 2",
    "",
    "> Standard markdown quote",
  ].join("\n");

  const html = renderAppMarkdown(markdown);

  assert.match(html, /^<div class="markdown">/);
  assert.match(html, /<h1>Heading 1<\/h1>/);
  assert.match(html, /<h2>Heading 2<\/h2>/);
  assert.match(
    html,
    /<blockquote>\s*<p>Standard markdown quote<\/p>\s*<\/blockquote>/,
  );
});

test('AppMarkdown renders HTML <blockquote class="quote"> with footer intact and no NBSP corruption', () => {
  const input = [
    '<blockquote class="quote">',
    "  <p>Hãy là chính mình một cách trọn vẹn.</p>",
    "  <footer>— Thánh Phanxicô Salêsiô</footer>",
    "</blockquote>",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), input);

  const html = renderAppMarkdown(input);

  assert.doesNotMatch(html, /\u00A0/);
  assert.match(
    html,
    /<blockquote class="quote">\s*<p>Hãy là chính mình một cách trọn vẹn\.<\/p>\s*<footer>— Thánh Phanxicô Salêsiô<\/footer>\s*<\/blockquote>/,
  );
});

test("AppMarkdown footnote heading retains text-base and text-gray-900 classes without sr-only", () => {
  const markdown = [
    "Đoạn văn có chú thích[^1].",
    "",
    "[^1]: Nội dung chú thích.",
  ].join("\n");

  const html = renderAppMarkdown(markdown);

  const headingMatch = html.match(
    /<h2 id="(?:user-content-)?footnote-label" class="([^"]+)">/,
  );
  assert.ok(headingMatch, "expected footnote label heading in rendered HTML");

  const classes = (headingMatch[1] ?? "").split(/\s+/);
  assert.ok(classes.includes("text-base"), "expected text-base class");
  assert.ok(classes.includes("text-gray-900"), "expected text-gray-900 class");
  assert.equal(
    classes.includes("sr-only"),
    false,
    "expected sr-only to be stripped",
  );
});
