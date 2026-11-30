import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const WORKSPACE_ROOT = process.cwd();
const POST_TEMPLATES_DIR = path.resolve(
  WORKSPACE_ROOT,
  "src/components/post-templates",
);

const TEMPLATE_FILES = [
  "bilingual-quote-card-view.tsx",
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

const DESKTOP_BODY_SIZE_PATTERN =
  /\b(?:lg:text-xl|lg:text-\[1\.3125rem\]|lg:text-\[1\.55rem\]|lg:text-\[2rem\]|md:text-\[clamp\(18px,2vw,26px\)\])/;

function readTemplateSource(fileName: string): string {
  return fs.readFileSync(path.join(POST_TEMPLATES_DIR, fileName), "utf8");
}

test("all 12 post templates define increased desktop body font sizes", () => {
  for (const fileName of TEMPLATE_FILES) {
    const source = readTemplateSource(fileName);

    assert.match(
      source,
      DESKTOP_BODY_SIZE_PATTERN,
      `expected ${fileName} to define increased desktop body font size`,
    );
  }
});
