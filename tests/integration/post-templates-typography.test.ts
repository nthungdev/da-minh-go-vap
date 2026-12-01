import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const WORKSPACE_ROOT = process.cwd();
const POST_TEMPLATES_DIR = path.resolve(
  WORKSPACE_ROOT,
  "src/components/post-templates",
);

const BODY_TEMPLATE_FILES = [
  "catechism-qa-series-view.tsx",
  "dominican-spirituality-view.tsx",
  "event-gallery-report-view.tsx",
  "gospel-reflection-card-view.tsx",
  "gospel-reflection-split-view.tsx",
  "kids-bible-story-view.tsx",
  "news-article-featured-view.tsx",
  "parable-life-lesson-view.tsx",
  "saint-biography-view.tsx",
  "tribute-profile-view.tsx",
  "vertical-video-prayer-view.tsx",
] as const;

const TEMPLATES_WITH_TOP_HEADING = [
  "catechism-qa-series-view.tsx",
  "dominican-spirituality-view.tsx",
  "event-gallery-report-view.tsx",
  "gospel-reflection-card-view.tsx",
  "gospel-reflection-split-view.tsx",
  "kids-bible-story-view.tsx",
  "saint-biography-view.tsx",
] as const;

const GLOBALS_CSS_PATH = path.resolve(
  WORKSPACE_ROOT,
  "src/app/(app)/globals.css",
);

function readTemplateSource(fileName: string): string {
  return fs.readFileSync(path.join(POST_TEMPLATES_DIR, fileName), "utf8");
}

test("all 11 body-prose post templates use prose, 16px mobile, and 20px desktop body font sizes", () => {
  for (const fileName of BODY_TEMPLATE_FILES) {
    const source = readTemplateSource(fileName);

    assert.match(
      source,
      /\bprose\b/,
      `expected ${fileName} to use prose on AppMarkdown`,
    );
    assert.match(
      source,
      /\btext-base\b/,
      `expected ${fileName} to define 16px (text-base) mobile body font size`,
    );
    assert.match(
      source,
      /\blg:text-xl\b/,
      `expected ${fileName} to define 20px (lg:text-xl) desktop body font size`,
    );
  }
});

test("post templates scale top headings on desktop relative to 20px body", () => {
  for (const fileName of TEMPLATES_WITH_TOP_HEADING) {
    const source = readTemplateSource(fileName);

    assert.match(
      source,
      /\blg:text-3xl\b/,
      `expected ${fileName} to define lg:text-3xl for non-hidden template heading`,
    );
    assert.match(
      source,
      /\blg:text-4xl\b/,
      `expected ${fileName} to define lg:text-4xl for hidden-title template heading`,
    );
  }
});

test("globals.css customizes .markdown.prose with theme tokens and em-based headings", () => {
  const globalsCss = fs.readFileSync(GLOBALS_CSS_PATH, "utf8");

  assert.match(globalsCss, /&\.prose\s*\{/);
  assert.match(globalsCss, /--tw-prose-body:\s*var\(--color-foreground\)/);
  assert.match(globalsCss, /font-size:\s*1\.8em;/);
  assert.match(globalsCss, /font-size:\s*1\.4em;/);
  assert.match(globalsCss, /font-size:\s*1\.15em;/);
});

test("bilingual quote card keeps display quote typography on desktop", () => {
  const source = readTemplateSource("bilingual-quote-card-view.tsx");

  assert.match(
    source,
    /\blg:text-\[2rem\]/,
    "expected bilingual-quote-card-view.tsx to define desktop quote font size",
  );
});
