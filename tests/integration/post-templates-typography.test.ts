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

function readTemplateSource(fileName: string): string {
  return fs.readFileSync(path.join(POST_TEMPLATES_DIR, fileName), "utf8");
}

test("all 11 body-prose post templates use 16px mobile and 20px desktop body font sizes", () => {
  for (const fileName of BODY_TEMPLATE_FILES) {
    const source = readTemplateSource(fileName);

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

test("bilingual quote card keeps display quote typography on desktop", () => {
  const source = readTemplateSource("bilingual-quote-card-view.tsx");

  assert.match(
    source,
    /\blg:text-\[2rem\]/,
    "expected bilingual-quote-card-view.tsx to define desktop quote font size",
  );
});
