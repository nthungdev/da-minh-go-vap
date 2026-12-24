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

process.env.NEXT_PUBLIC_MEDIA_CDN_URL = "https://cdn.example.test";
const { default: AppMarkdown } = await import(
  "../../src/components/app-markdown.tsx"
);

function renderAppMarkdown(
  content: string,
  options: { fullWidthBanners?: boolean } = {},
): string {
  const Component = AppMarkdown as ComponentType<{
    locale?: string;
    fullWidthBanners?: boolean;
  }>;
  return renderToStaticMarkup(
    createElement(Component, { locale: "vi", ...options }, content),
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

async function compileGlobalsCss(): Promise<{
  themeVars: Record<string, string>;
  markdownDeclarations: Record<string, string>;
  markdownRules: ResolvedMarkdownRule[];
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

const BANNER_HTML =
  '<div class="md-image">\n  <img src="/api/media/file/banner (1).jpg" alt="Banner">\n</div>';

function getImgTag(html: string): string {
  const tag = html.match(/<img[^>]*>/)?.[0];
  assert.ok(tag, "expected an <img> tag");
  return tag;
}

test("AppMarkdown stretches .md-image images when fullWidthBanners is set", () => {
  const img = getImgTag(
    renderAppMarkdown(BANNER_HTML, { fullWidthBanners: true }),
  );

  assert.match(img, /class="[^"]* w-full /);
  assert.doesNotMatch(img, / (?:width|height)="/);

  const srcSet = img.match(/srcSet="([^"]*)"/i)?.[1] ?? "";
  const candidates = srcSet.split(", ");
  assert.deepEqual(
    candidates.map((candidate) => candidate.split(" ")[1]),
    ["800w", "1280w", "1920w"],
  );
  for (const candidate of candidates) {
    assert.equal(candidate.split(" ").length, 2);
    assert.match(candidate, /\/banner%20\(1\)\.jpg /);
  }
});

test("AppMarkdown keeps default sizing for images that are not page banners", () => {
  const plainImage = "![Photo](/api/media/file/photo.jpg)";
  const cases = [
    renderAppMarkdown(BANNER_HTML),
    renderAppMarkdown(plainImage, { fullWidthBanners: true }),
  ];

  for (const html of cases) {
    const img = getImgTag(html);
    assert.match(img, / width="800" height="450"/);
    assert.doesNotMatch(img, / w-full|srcset/i);
  }
});

test("AppMarkdown keeps an authored size on .md-image images", () => {
  const img = getImgTag(
    renderAppMarkdown(
      '<div class="md-image"><img src="/api/media/file/a.jpg" width="300" height="200"></div>',
      { fullWidthBanners: true },
    ),
  );
  assert.match(img, / width="300" height="200"/);
  assert.doesNotMatch(img, / w-full|srcset/i);
});

function getVideoTag(html: string): string {
  const tag = html.match(/<video[^>]*>/)?.[0];
  assert.ok(tag, "expected a <video> tag");
  return tag;
}

test("AppMarkdown serves Payload videos from the CDN and defers loading", () => {
  const video = getVideoTag(
    renderAppMarkdown(
      '<div class="md-video">\n  <video \n    src="/api/media/file/Misione%202.mp4"\n    autoplay \n    muted \n    loop \n    playsinline\n  ></video>\n</div>',
    ),
  );

  assert.match(video, / src="https:\/\/cdn\.example\.test\/Misione%202\.mp4"/);
  assert.match(video, / preload="none"/);
  // The attribute would override preload="none" and download the file at once.
  assert.doesNotMatch(video, / autoplay/i);
  for (const attribute of ["muted", "loop", "playsinline"]) {
    assert.match(video, new RegExp(` ${attribute}=""`, "i"));
  }
  assert.match(video, / width="1920" height="576"/);
});

test("AppMarkdown rewrites <source> URLs and Payload posters", () => {
  const html = renderAppMarkdown(
    '<video controls poster="/api/media/file/cover.jpg"><source src="/api/media/file/a.mp4" type="video/mp4"></video>',
  );

  assert.match(html, /<source[^>]* src="https:\/\/cdn\.example\.test\/a\.mp4"/);
  assert.match(
    getVideoTag(html),
    / poster="https:\/\/cdn\.example\.test\/cdn-cgi\/image\/[^"]*\/cover\.jpg"/,
  );
});

test("AppMarkdown keeps authored video sizes and external URLs", () => {
  const video = getVideoTag(
    renderAppMarkdown(
      '<video src="https://example.com/a.mp4" poster="https://example.com/a.jpg" width="640" height="360"></video>',
    ),
  );

  assert.match(video, / src="https:\/\/example\.com\/a\.mp4"/);
  assert.match(video, / poster="https:\/\/example\.com\/a\.jpg"/);
  assert.match(video, / width="640" height="360"/);

  const styledVideo = getVideoTag(
    renderAppMarkdown(
      '<video src="/api/media/file/a.mp4" style="width: 50%"></video>',
    ),
  );
  assert.doesNotMatch(styledVideo, / (?:width|height)="/);
});
