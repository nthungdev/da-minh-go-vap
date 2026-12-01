import assert from "node:assert/strict";
import test from "node:test";
import {
  LEGACY_TAILWIND_CLASSES,
  MIGRATED_CLASS_PREFIX,
  MIGRATED_STYLE_ATTR,
  MIGRATED_STYLE_MARKER,
  migrateLegacyMarkdownTailwind,
} from "./legacy-markdown-tailwind-migrator.ts";
import { preserveMarkdownWhitespace } from "./markdown-whitespace.ts";

test("migrates Cluster 1 (.suyniem-card-2025) figure and figcaption while preserving author style", () => {
  const authorStyle = `<style>
  .suyniem-card-2025 .card { max-width: 100%; padding: 26px; }
  .suyniem-card-2025 .float-image { float: left; width: 42%; }
</style>`;

  const input = `<!-- SUY NIEM 2025 -->
${authorStyle}
<div class="suyniem-card-2025">
  <article class="card">
    <figure class="float-image">
      <img src="/api/media/file/sample.jpg"
           alt="Minh hoa"
           loading="lazy"
           class="rounded-lg shadow-md w-full h-auto object-contain transition-transform duration-300 ease-in-out hover:scale-105">
      <figcaption class="text-sm text-gray-500 italic mt-2 text-center">
        Chu thich hinh anh
      </figcaption>
    </figure>
  </article>
</div>`;

  const result = migrateLegacyMarkdownTailwind(input);

  assert.equal(result.changed, true);
  assert.deepEqual(result.unmappedClasses, []);
  assert.deepEqual(result.migratedClasses, [
    "duration-300",
    "ease-in-out",
    "h-auto",
    "hover:scale-105",
    "italic",
    "mt-2",
    "object-contain",
    "rounded-lg",
    "shadow-md",
    "text-center",
    "text-gray-500",
    "text-sm",
    "transition-transform",
    "w-full",
  ]);
  assert.ok(
    result.body.startsWith(
      `<style ${MIGRATED_STYLE_ATTR}>\n${MIGRATED_STYLE_MARKER}\n`,
    ),
  );
  assert.ok(result.body.includes(authorStyle));
  assert.ok(result.body.includes('<div class="suyniem-card-2025">'));
  assert.ok(result.body.includes('<figure class="float-image">'));
  assert.ok(
    result.body.includes(
      'class="ndmgv-tw-rounded-lg ndmgv-tw-shadow-md ndmgv-tw-w-full ndmgv-tw-h-auto ndmgv-tw-object-contain ndmgv-tw-transition-transform ndmgv-tw-duration-300 ndmgv-tw-ease-in-out ndmgv-tw-hover-scale-105"',
    ),
  );
  assert.ok(
    result.body.includes(
      '<figcaption class="ndmgv-tw-text-sm ndmgv-tw-text-gray-500 ndmgv-tw-italic ndmgv-tw-mt-2 ndmgv-tw-text-center">',
    ),
  );
  assert.ok(
    result.body.includes(
      ".ndmgv-tw-hover-scale-105:hover { transform: scale(1.05); }",
    ),
  );
  // Migrated block must appear before author <style> so author rules retain priority.
  assert.ok(
    result.body.indexOf(MIGRATED_STYLE_ATTR) < result.body.indexOf(authorStyle),
  );
});

test("migrates Cluster 2 (.ndmgv-scope) grids, section cards, blockquote banners, space-y, and responsive rules", () => {
  const input = `<div class="ndmgv-scope">
  <blockquote class="max-w-5xl mx-auto bg-gray-50 border-l-4 border-blue-500 px-6 py-4 mb-8 rounded-lg shadow-sm text-gray-700 leading-relaxed">
    <h1 class="text-3xl md:text-4xl font-bold text-center text-gray-800">Tieu de</h1>
  </blockquote>
  <section class="p-8 md:p-10 space-y-10 bg-white rounded-2xl shadow-lg mb-12 font-sans text-xl md:text-2xl lg:text-[25px]">
    <div class="space-y-6 mt-8">
      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-8 items-center">
        <a href="/link" class="text-blue-600 hover:underline">Xem them</a>
      </div>
    </div>
  </section>
</div>`;

  const result = migrateLegacyMarkdownTailwind(input);

  assert.equal(result.changed, true);
  assert.deepEqual(result.unmappedClasses, []);
  assert.ok(result.body.includes('<div class="ndmgv-scope">'));
  assert.ok(
    result.body.includes(
      ".ndmgv-tw-space-y-6 > :not([hidden]) ~ :not([hidden]) { margin-top: 1.5rem; }",
    ),
  );
  assert.ok(
    result.body.includes(
      ".ndmgv-tw-space-y-10 > :not([hidden]) ~ :not([hidden]) { margin-top: 2.5rem; }",
    ),
  );
  assert.ok(
    result.body.includes(
      ".ndmgv-tw-hover-underline:hover { text-decoration-line: underline; }",
    ),
  );

  // Breakpoints must appear in mobile-first order: 640px -> 768px -> 1024px.
  const smIndex = result.body.indexOf("@media (min-width: 640px)");
  const mdIndex = result.body.indexOf("@media (min-width: 768px)");
  const lgIndex = result.body.indexOf("@media (min-width: 1024px)");
  assert.ok(smIndex > 0 && mdIndex > smIndex && lgIndex > mdIndex);
  assert.ok(
    result.body.includes(
      "  .ndmgv-tw-sm-grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }",
    ),
  );
  assert.ok(result.body.includes("  .ndmgv-tw-md-p-10 { padding: 2.5rem; }"));
  assert.ok(
    result.body.includes("  .ndmgv-tw-lg-text-25px { font-size: 25px; }"),
  );
  assert.ok(
    result.body.includes(
      "  .ndmgv-tw-lg-grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }",
    ),
  );
});

test("prepends style block cleanly for posts without an existing <style> tag", () => {
  const input = `<article class="news-container max-w-5xl mx-auto bg-white rounded-2xl shadow-lg overflow-hidden">
  <div class="flex flex-wrap gap-6 items-start">
    <div class="basis-[30%] min-w-[250px]">
      <img src="/a.jpg" class="w-full aspect-[4/3] h-[300px] object-cover">
    </div>
    <div class="basis-[70%] flex-1">
      <p class="text-base md:text-lg lg:text-xl text-right">English article</p>
    </div>
  </div>
</article>`;

  const result = migrateLegacyMarkdownTailwind(input);

  assert.equal(result.changed, true);
  assert.deepEqual(result.unmappedClasses, []);
  assert.ok(result.body.startsWith(`<style ${MIGRATED_STYLE_ATTR}>\n`));
  assert.ok(result.body.includes('class="news-container ndmgv-tw-max-w-5xl'));
  assert.ok(
    result.body.includes(".ndmgv-tw-aspect-4-3 { aspect-ratio: 4 / 3; }"),
  );
  assert.ok(result.body.includes(".ndmgv-tw-basis-30pct { flex-basis: 30%; }"));
  assert.ok(result.body.includes(".ndmgv-tw-basis-70pct { flex-basis: 70%; }"));
  assert.ok(
    result.body.includes(".ndmgv-tw-min-w-250px { min-width: 250px; }"),
  );
  assert.ok(result.body.includes(".ndmgv-tw-h-300px { height: 300px; }"));
});

test("is idempotent on repeated runs and updates in place when new classes are added later", () => {
  const input = `<div class="grid md:grid-cols-2 gap-8"><p class="text-gray-700">Hello</p></div>`;

  const first = migrateLegacyMarkdownTailwind(input);
  assert.equal(first.changed, true);

  const second = migrateLegacyMarkdownTailwind(first.body);
  assert.equal(second.changed, false);
  assert.equal(second.body, first.body);
  assert.deepEqual(second.migratedClasses, []);
  assert.deepEqual(second.unmappedClasses, []);

  // Incremental re-migration when an editor adds another legacy Tailwind class later.
  const edited = first.body.replace(
    "</p></div>",
    '</p><span class="mt-6 text-right">Added</span></div>',
  );
  const third = migrateLegacyMarkdownTailwind(edited);
  assert.equal(third.changed, true);
  assert.deepEqual(third.migratedClasses, ["mt-6", "text-right"]);
  assert.equal(third.body.match(/data-legacy-migrated="true"/g)?.length, 1);
  // Retains previously migrated CSS rules alongside newly added rules.
  assert.ok(third.body.includes(".ndmgv-tw-grid { display: grid; }"));
  assert.ok(third.body.includes(".ndmgv-tw-mt-6 { margin-top: 1.5rem; }"));
  assert.ok(third.body.includes(".ndmgv-tw-text-right { text-align: right; }"));

  const fourth = migrateLegacyMarkdownTailwind(third.body);
  assert.equal(fourth.changed, false);
  assert.equal(fourth.body, third.body);
});

test("skips classes already defined in author <style> blocks", () => {
  const input = `<style>
  /* Comment mentioning .mt-8 should not count as a selector */
  .rosary-section .grid { display: grid; gap: 18px; background: url("photo.jpg"); }
  @media (min-width: 768px) {
    .container { max-width: 960px; }
  }
</style>
<section class="rosary-section">
  <div class="container">
    <div class="grid mt-8">
      <p class="text-gray-600">Body</p>
    </div>
  </div>
</section>`;

  const result = migrateLegacyMarkdownTailwind(input);

  assert.equal(result.changed, true);
  assert.deepEqual(result.migratedClasses, ["mt-8", "text-gray-600"]);
  assert.deepEqual(result.unmappedClasses, []);
  assert.ok(result.body.includes('<div class="container">'));
  assert.ok(result.body.includes('<div class="grid ndmgv-tw-mt-8">'));
  assert.ok(!result.body.includes(".ndmgv-tw-container"));
  assert.ok(!result.body.includes(".ndmgv-tw-grid"));
});

test("preserves plain markdown, fenced code blocks, inline code, comments, and raw-text elements", () => {
  const input = `# Plain Heading

Plain prose mentioning class="p-8 bg-white" and \`<div class="grid gap-8">inline</div>\`.

\`\`\`html
<div class="max-w-5xl mx-auto p-8">
  <p class="text-gray-700">Fenced backtick code</p>
</div>
\`\`\`

~~~html
<section class="p-6 shadow-lg">Fenced tilde code</section>
~~~

<!-- <div class="bg-white rounded-xl">Commented HTML</div> -->

<pre><span class="text-sm text-gray-500">Preformatted</span></pre>
<script>const html = '<div class="flex gap-4"></div>';</script>`;

  const result = migrateLegacyMarkdownTailwind(input);

  assert.equal(result.changed, false);
  assert.equal(result.body, input);
  assert.deepEqual(result.migratedClasses, []);
  assert.deepEqual(result.unmappedClasses, []);
});

test("handles single-quoted class attributes and malformed quotes inside preceding attributes", () => {
  const input = `<img src="/api/media/file/photo.webp"
alt="Suy gam qua sach "Cau nguyen la le song"
loading="lazy"
class='rounded-lg shadow-md w-full'>`;

  const result = migrateLegacyMarkdownTailwind(input);

  assert.equal(result.changed, true);
  assert.deepEqual(result.migratedClasses, [
    "rounded-lg",
    "shadow-md",
    "w-full",
  ]);
  assert.ok(
    result.body.includes(
      "class='ndmgv-tw-rounded-lg ndmgv-tw-shadow-md ndmgv-tw-w-full'",
    ),
  );
});

test("reports unmapped Tailwind-looking classes without flagging custom author classes", () => {
  const input = `<article class="news-container quote content left right mt-8 bg-red-500 md:flex-row w-[420px]">
  <p class="poem">Text</p>
</article>`;

  const result = migrateLegacyMarkdownTailwind(input);

  assert.equal(result.changed, true);
  assert.deepEqual(result.migratedClasses, ["mt-8"]);
  assert.deepEqual(result.unmappedClasses, [
    "bg-red-500",
    "md:flex-row",
    "w-[420px]",
  ]);
  assert.ok(
    result.body.includes(
      'class="news-container quote content left right ndmgv-tw-mt-8 bg-red-500 md:flex-row w-[420px]"',
    ),
  );
});

test("maps all 88 audited legacy Tailwind classes cleanly and stays compatible with preserveMarkdownWhitespace", () => {
  assert.equal(LEGACY_TAILWIND_CLASSES.length, 88);

  const input = `<div class="${LEGACY_TAILWIND_CLASSES.join(" ")}">All audited utilities</div>`;
  const first = migrateLegacyMarkdownTailwind(input);

  assert.equal(first.changed, true);
  assert.equal(first.migratedClasses.length, 88);
  assert.deepEqual(first.unmappedClasses, []);

  // No unmigrated raw class token should remain on the element.
  const classMatch = first.body.match(/<div class="([^"]+)">/);
  assert.ok(classMatch?.[1]);
  const rewrittenTokens = classMatch[1].split(/\s+/);
  assert.equal(rewrittenTokens.length, 88);
  for (const token of rewrittenTokens) {
    assert.ok(
      token.startsWith(MIGRATED_CLASS_PREFIX),
      `Expected ${token} to start with ${MIGRATED_CLASS_PREFIX}`,
    );
  }

  // Injected <style> block has zero blank lines and passes preserveMarkdownWhitespace intact.
  const wsProcessed = preserveMarkdownWhitespace(first.body);
  const styleMatch = wsProcessed.match(
    /<style\b[^>]*data-legacy-migrated="true"[^>]*>[\s\S]*?<\/style>/i,
  );
  assert.ok(styleMatch?.[0]);
  assert.ok(!styleMatch[0].includes("\u00A0"));
  assert.ok(!styleMatch[0].includes("\n\n"));

  // Second pass is strictly idempotent.
  const second = migrateLegacyMarkdownTailwind(first.body);
  assert.equal(second.changed, false);
  assert.equal(second.body, first.body);
});

test("avoids regex backtracking on unclosed url(...) and preserves selectors after quoted comment markers in <style>", () => {
  const unclosedUrlCss = `<style>
  .hero { background: url(${" ".repeat(5000)}; }
  .quote-guard::before { content: "/*"; }
  .container { max-width: 960px; }
  .quote-end::after { content: "*/"; }
</style>
<div class="container mt-8">Content</div>`;

  const startedAt = performance.now();
  const result = migrateLegacyMarkdownTailwind(unclosedUrlCss);
  const elapsedMs = performance.now() - startedAt;

  assert.ok(
    elapsedMs < 50,
    `Expected CSS noise stripping to finish in <50ms, took ${elapsedMs.toFixed(2)}ms`,
  );
  assert.equal(result.changed, true);
  assert.deepEqual(result.migratedClasses, ["mt-8"]);
  assert.ok(result.body.includes('<div class="container ndmgv-tw-mt-8">'));
  assert.ok(!result.body.includes(".ndmgv-tw-container"));
});

test("does not mutate class attributes nested inside other attribute values", () => {
  const input = `<div data-snippet='<span class="p-8"></span>' class="mt-8">
  <img alt='Example class="text-sm"' src="/a.jpg" class="w-full">
</div>`;

  const result = migrateLegacyMarkdownTailwind(input);

  assert.equal(result.changed, true);
  assert.deepEqual(result.migratedClasses, ["mt-8", "w-full"]);
  assert.deepEqual(result.unmappedClasses, []);
  assert.ok(
    result.body.includes(
      `<div data-snippet='<span class="p-8"></span>' class="ndmgv-tw-mt-8">`,
    ),
  );
  assert.ok(
    result.body.includes(
      `<img alt='Example class="text-sm"' src="/a.jpg" class="ndmgv-tw-w-full">`,
    ),
  );
});

test("ignores <style> blocks inside fenced code blocks, inline code, and HTML comments", () => {
  const fencedAuthorStyle = `\`\`\`html
<style>.mt-8 { margin-top: 99px; }</style>
<style data-legacy-migrated="true">/* fake fenced block */</style>
\`\`\``;
  const commentedMigratedStyle = `<!-- <style data-legacy-migrated="true">/* fake commented block */</style> <style>.p-6 { padding: 99px; }</style> -->`;
  const inlineStyleDoc =
    "Reference `<style>.text-center { text-align: left; }</style>` inline.";

  const input = `${fencedAuthorStyle}

${commentedMigratedStyle}

${inlineStyleDoc}

<div class="mt-8 p-6 text-center">Real HTML</div>`;

  const result = migrateLegacyMarkdownTailwind(input);

  assert.equal(result.changed, true);
  assert.deepEqual(result.migratedClasses, ["mt-8", "p-6", "text-center"]);
  assert.ok(result.body.startsWith(`<style ${MIGRATED_STYLE_ATTR}>\n`));
  assert.ok(result.body.includes(fencedAuthorStyle));
  assert.ok(result.body.includes(commentedMigratedStyle));
  assert.ok(result.body.includes(inlineStyleDoc));
  assert.ok(
    result.body.includes(
      '<div class="ndmgv-tw-mt-8 ndmgv-tw-p-6 ndmgv-tw-text-center">Real HTML</div>',
    ),
  );

  // Subsequent pass must remain idempotent and not touch the fake blocks.
  const second = migrateLegacyMarkdownTailwind(result.body);
  assert.equal(second.changed, false);
  assert.equal(second.body, result.body);
});
