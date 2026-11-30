import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import tailwindcss from "@tailwindcss/postcss";
import postcss from "postcss";

const WORKSPACE_ROOT = process.cwd();
const GLOBALS_CSS_PATH = path.resolve(
  WORKSPACE_ROOT,
  "src/app/(app)/globals.css",
);
const POST_TEMPLATES_DIR = path.resolve(
  WORKSPACE_ROOT,
  "src/components/post-templates",
);
const PUBLIC_TAG_LIST_PATH = path.resolve(
  WORKSPACE_ROOT,
  "src/components/public-tag-list.tsx",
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

const TEMPLATES_WITH_PRIMARY_HEADING = new Set<string>([
  "catechism-qa-series-view.tsx",
  "dominican-spirituality-view.tsx",
  "event-gallery-report-view.tsx",
  "gospel-reflection-card-view.tsx",
  "gospel-reflection-split-view.tsx",
  "kids-bible-story-view.tsx",
  "saint-biography-view.tsx",
]);

const TEMPLATES_WITH_SECTION_OR_H2_HEADING = new Set<string>([
  "catechism-qa-series-view.tsx",
  "dominican-spirituality-view.tsx",
  "gospel-reflection-split-view.tsx",
  "saint-biography-view.tsx",
  "tribute-profile-view.tsx",
]);

function readTemplateSource(fileName: string): string {
  return fs.readFileSync(path.join(POST_TEMPLATES_DIR, fileName), "utf8");
}

test("PublicTagList uses brand-orange pill tokens with hover and active states", () => {
  const source = fs.readFileSync(PUBLIC_TAG_LIST_PATH, "utf8");

  assert.match(source, /\bbg-brand-orange\b/);
  assert.match(source, /\bborder-brand-orange\b/);
  assert.match(source, /\btext-white\b/);
  assert.match(source, /\bhover:bg-brand-orange-hover\b/);
  assert.match(source, /\bactive:bg-brand-orange-active\b/);
});

test("post templates style primary/H1 and section/H2 headings with brand colors", () => {
  for (const fileName of TEMPLATE_FILES) {
    const source = readTemplateSource(fileName);

    if (TEMPLATES_WITH_PRIMARY_HEADING.has(fileName)) {
      assert.match(
        source,
        /\btext-brand-orange\b/,
        `expected ${fileName} primary heading to use text-brand-orange`,
      );
    }

    if (TEMPLATES_WITH_SECTION_OR_H2_HEADING.has(fileName)) {
      assert.match(
        source,
        /\btext-brand-teal\b/,
        `expected ${fileName} section/h2 heading to use text-brand-teal`,
      );
    }

    if (source.includes("<AppMarkdown")) {
      assert.ok(
        source.includes("[&_h1]:text-brand-orange"),
        `expected ${fileName} AppMarkdown to style h1 with brand-orange`,
      );
      assert.ok(
        source.includes(
          "[&_h2:not(#footnote-label,#user-content-footnote-label)]:text-brand-teal",
        ),
        `expected ${fileName} AppMarkdown to style non-footnote h2 with brand-teal`,
      );
    }
  }
});

test("compiled Tailwind CSS emits brand-orange and brand-teal utility classes", async () => {
  const sourceCss = fs.readFileSync(GLOBALS_CSS_PATH, "utf8");
  const result = await postcss([tailwindcss()]).process(sourceCss, {
    from: GLOBALS_CSS_PATH,
  });

  assert.match(
    result.css,
    /\.bg-brand-orange\s*\{[^}]*var\(--color-brand-orange\)/,
  );
  assert.match(
    result.css,
    /\.text-brand-orange\s*\{[^}]*var\(--color-brand-orange\)/,
  );
  assert.match(
    result.css,
    /\.text-brand-teal\s*\{[^}]*var\(--color-brand-teal\)/,
  );
});
