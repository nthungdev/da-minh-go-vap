import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import {
  getNextFootnoteNumber,
  insertFootnoteMarkup,
} from "../../src/payload/fields/markdown/footnote-markup.ts";
import { preserveMarkdownWhitespace } from "../../src/utils/markdown-whitespace.ts";

test("preserveMarkdownWhitespace preserves single-line footnote definitions", () => {
  const input = [
    "Paragraph with a footnote[^1].",
    "",
    "[^1]: Single-line footnote definition.",
    "  [^2]: Footnote definition with 2 leading spaces.",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), input);
});

test("preserveMarkdownWhitespace preserves 4-space and tab-indented multi-line footnote continuations", () => {
  const input = [
    "Main text[^1].",
    "",
    "[^1]: First line of footnote.",
    "    Second line with 4 spaces.",
    "",
    "    Second paragraph with 4 spaces.",
    "\tTab-indented continuation.",
    "",
    "    Indented paragraph outside footnote should still convert below:",
    "",
    "Normal paragraph.",
    "    Four-space indented paragraph.",
  ].join("\n");

  const expected = [
    "Main text[^1].",
    "",
    "[^1]: First line of footnote.",
    "    Second line with 4 spaces.",
    "",
    "    Second paragraph with 4 spaces.",
    "\tTab-indented continuation.",
    "",
    "    Indented paragraph outside footnote should still convert below:",
    "",
    "Normal paragraph.",
    "\u00A0\u00A0\u00A0\u00A0Four-space indented paragraph.",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("preserveMarkdownWhitespace ends footnote context when a non-indented paragraph follows a blank line", () => {
  const input = [
    "[^1]: Footnote text.",
    "",
    "Regular paragraph after footnote.",
    "    Indented regular line.",
  ].join("\n");

  const expected = [
    "[^1]: Footnote text.",
    "",
    "Regular paragraph after footnote.",
    "\u00A0\u00A0\u00A0\u00A0Indented regular line.",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("getNextFootnoteNumber computes the next sequential number from existing markers", () => {
  assert.equal(getNextFootnoteNumber("Plain text without footnotes."), 1);
  assert.equal(getNextFootnoteNumber("Text[^note] with named footnote."), 1);
  assert.equal(
    getNextFootnoteNumber("First[^1] and third[^3].\n\n[^1]: A\n[^3]: B"),
    4,
  );
});

test("insertFootnoteMarkup inserts [^n] at cursor and appends [^n]:  at bottom with clean spacing", () => {
  const first = insertFootnoteMarkup("Hello world.", 5);
  assert.equal(first.footnoteNumber, 1);
  assert.equal(first.nextValue, "Hello[^1] world.\n\n[^1]: ");
  assert.equal(first.replacementStart, 5);
  assert.equal(first.replacementText, "[^1] world.\n\n[^1]: ");

  const second = insertFootnoteMarkup("Hello[^1] world.\n\n[^1]: First.", 15);
  assert.equal(second.footnoteNumber, 2);
  assert.equal(
    second.nextValue,
    "Hello[^1] world[^2].\n\n[^1]: First.\n\n[^2]: ",
  );

  const trailingNewline = insertFootnoteMarkup(
    "Line ending with newline.\n",
    25,
  );
  assert.equal(trailingNewline.footnoteNumber, 1);
  assert.equal(
    trailingNewline.nextValue,
    "Line ending with newline.[^1]\n\n[^1]: ",
  );
});

function renderMarkdown(input: string): string {
  return renderToStaticMarkup(
    createElement(
      Markdown,
      { remarkPlugins: [remarkGfm], rehypePlugins: [rehypeRaw] },
      input,
    ),
  );
}

test("rendered footnotes have matching href=#id targets without double clobber prefix", () => {
  const input = preserveMarkdownWhitespace(
    [
      "First paragraph[^1] and second paragraph[^2].",
      "",
      "[^1]: First footnote.",
      "[^2]: Second footnote.",
    ].join("\n"),
  );

  const html = renderMarkdown(input);

  assert.equal(html.includes("user-content-user-content-"), false);

  const ids = new Set(
    Array.from(html.matchAll(/\bid="([^"]+)"/g), (m) => m[1]),
  );
  const hashRefs = Array.from(html.matchAll(/\bhref="#([^"]+)"/g), (m) => m[1]);

  assert.ok(hashRefs.length >= 4, "expected forward and back footnote links");
  for (const targetId of hashRefs) {
    assert.ok(
      ids.has(targetId),
      `expected href="#${targetId}" to match an element id in rendered HTML`,
    );
  }
});

test("raw HTML style blocks and class attributes render intact", () => {
  const html = renderMarkdown(
    preserveMarkdownWhitespace(
      [
        '<section class="vocation-invite" aria-labelledby="invite-title">',
        "  <style>",
        "    .card{color:red}",
        "  </style>",
        '  <h2 id="invite-title">Title</h2>',
        '  <div class="card">Body</div>',
        "</section>",
      ].join("\n"),
    ),
  );

  assert.doesNotMatch(html, /\u00A0/);
  assert.match(
    html,
    /<section class="vocation-invite" aria-labelledby="invite-title">/,
  );
  assert.match(html, /<style>\s*\.card\{color:red\}\s*<\/style>/);
  assert.match(html, /<h2 id="invite-title">/);
  assert.match(html, /<div class="card">Body<\/div>/);
});

test("preserveMarkdownWhitespace leaves indented CSS in a top-level style block untouched", () => {
  const input = [
    "<style>",
    "  .card {",
    "    color: red;",
    "",
    "  }",
    "</style>",
    "",
    "  Indented paragraph after the style block.",
  ].join("\n");

  const expected = [
    "<style>",
    "  .card {",
    "    color: red;",
    "",
    "  }",
    "</style>",
    "",
    "\u00A0\u00A0Indented paragraph after the style block.",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("preserveMarkdownWhitespace leaves block-level HTML untouched until a blank line", () => {
  const input = [
    '<div class="grid">',
    '  <div class="item">One</div>',
    '  <div class="item">Two</div>',
    "</div>",
    "",
    "  Indented paragraph.",
  ].join("\n");

  const expected = [
    '<div class="grid">',
    '  <div class="item">One</div>',
    '  <div class="item">Two</div>',
    "</div>",
    "",
    "\u00A0\u00A0Indented paragraph.",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("preserveMarkdownWhitespace handles single-line style blocks and comments", () => {
  const input = [
    "<style>.a{color:red}</style>",
    "  Indented paragraph.",
    "<!-- note",
    "  still a comment -->",
    "  Indented paragraph.",
  ].join("\n");

  const expected = [
    "<style>.a{color:red}</style>",
    "\u00A0\u00A0Indented paragraph.",
    "<!-- note",
    "  still a comment -->",
    "\u00A0\u00A0Indented paragraph.",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("preserveMarkdownWhitespace does not treat a lone inline tag inside a paragraph as an HTML block", () => {
  const input = ["Paragraph text", "<span>", "  continued"].join("\n");
  const expected = ["Paragraph text", "<span>", "\u00A0\u00A0continued"].join(
    "\n",
  );

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("style nested in a section keeps CSS split by blank lines inside the style element", () => {
  const html = renderMarkdown(
    preserveMarkdownWhitespace(
      [
        '<section class="vocation-invite">',
        "  <style>",
        "    :root{",
        "      --bg:#faf9f6;",
        "    }",
        "",
        "    .card{",
        "      border-radius:20px;",
        "    }",
        "  </style>",
        '  <div class="card">Body</div>',
        "</section>",
      ].join("\n"),
    ),
  );

  assert.doesNotMatch(html, / /);
  assert.match(
    html,
    /<style>[^<]*\.card\{[^<]*border-radius:20px;[^<]*<\/style>/,
  );
  assert.doesNotMatch(html, /<p>[^<]*\.card/);
  assert.match(html, /<div class="card">Body<\/div>/);
});

test("style opened on the same line as a block tag stays raw across blank lines", () => {
  for (const opener of [
    '<section class="x"><style>',
    "<div>",
    "<div><p>ok</p><style>",
  ]) {
    const isRaw = opener.endsWith("<style>");
    const lines = isRaw
      ? [
          opener,
          "  .a{",
          "    color:red;",
          "  }",
          "",
          "    .b{",
          "      color:blue;",
          "    }",
          "  </style>",
          "</section>",
        ]
      : [
          opener,
          "  <style>",
          "  .a{color:red}",
          "",
          "    .b{",
          "      color:blue;",
          "    }",
          "  </style>",
          "</div>",
        ];
    const html = renderMarkdown(preserveMarkdownWhitespace(lines.join("\n")));
    assert.doesNotMatch(html, /\u00A0/, opener);
    assert.match(
      html,
      /<style>[^<]*\.b\{[^<]*color:blue;[^<]*<\/style>/,
      opener,
    );
  }
});

test("preserveMarkdownWhitespace stays raw when a line closes one style and opens another", () => {
  const input = [
    "<style>",
    "  .a{}",
    "</style><style>",
    "  .b{}",
    "",
    "  .c{}",
    "</style>",
  ].join("\n");
  assert.equal(preserveMarkdownWhitespace(input), input);
});

test("multi-line HTML open tags render as real elements without NBSP corruption", () => {
  const imageCard = [
    '<a class="image-link-card"',
    '   href="https://dongdaminhgovap.org/bantin/tinnoibo"',
    '   target="_blank"',
    '   rel="noopener noreferrer"',
    '   aria-label="Thông tin nội bộ Hội dòng">',
    '  <div class="image-link-wrapper">',
    '    <img src="https://example.com/card.jpg" alt="Card" />',
    "  </div>",
    "</a>",
  ].join("\n");

  const preprocessedCard = preserveMarkdownWhitespace(imageCard);
  assert.equal(preprocessedCard, imageCard);

  const cardHtml = renderMarkdown(preprocessedCard);
  assert.doesNotMatch(cardHtml, /\u00A0/);
  assert.doesNotMatch(cardHtml, /&lt;a/);
  assert.match(
    cardHtml,
    /<a class="image-link-card" href="https:\/\/dongdaminhgovap\.org\/bantin\/tinnoibo"/,
  );
  assert.match(cardHtml, /<div class="image-link-wrapper">/);
});

test("multi-line indented HTML tags after comments render intact (diamond-menu)", () => {
  const input = [
    '<div class="diamond-menu">',
    "",
    "  <!-- PODCAST -->",
    '  <a href="https://dongdaminhgovap.org/vanhoa/audio"',
    '     target="_blank"',
    '     rel="noopener noreferrer"',
    '     class="diamond-item"',
    '     aria-label="Podcast">',
    '   <div class="diamond-icon-wrap">icon</div>',
    '   <div class="diamond-text-box">PODCAST</div>',
    "  </a>",
    "</div>",
  ].join("\n");

  const preprocessed = preserveMarkdownWhitespace(input);
  assert.equal(preprocessed, input);

  const html = renderMarkdown(preprocessed);
  assert.doesNotMatch(html, /\u00A0/);
  assert.doesNotMatch(html, /&lt;a/);
  assert.match(
    html,
    /<a href="https:\/\/dongdaminhgovap\.org\/vanhoa\/audio"[^>]*class="diamond-item"/,
  );
});

test("single-line HTML comments do not prevent following type-7 HTML blocks (icon-link-bar, vm-card)", () => {
  const input = [
    '<section class="icon-link-bar">',
    "  <style>.icon-link-bar { display: flex; }</style>",
    "",
    "  <!-- Item 1 -->",
    '  <a href="https://dongdaminhgovap.org/linhdao" target="_blank">',
    '    <div class="icon-circle">icon</div>',
    "    <span>TÂM TÌNH</span>",
    "  </a>",
    "",
    "  <!-- Item 2 -->",
    '  <a class="vm-card" href="#img2">',
    '    <div class="vm-card__body">Body</div>',
    "  </a>",
    "</section>",
  ].join("\n");

  const preprocessed = preserveMarkdownWhitespace(input);
  assert.equal(preprocessed, input);

  const html = renderMarkdown(preprocessed);
  assert.doesNotMatch(html, /\u00A0/);
  assert.doesNotMatch(html, /<p>/);
  assert.match(
    html,
    /<a href="https:\/\/dongdaminhgovap\.org\/linhdao" target="_blank">\s*<div class="icon-circle">icon<\/div>\s*<span>TÂM TÌNH<\/span>\s*<\/a>/,
  );
  assert.match(
    html,
    /<a class="vm-card" href="#img2">\s*<div class="vm-card__body">Body<\/div>\s*<\/a>/,
  );
});

test("multi-line inline HTML tags inside paragraphs preserve attributes without affecting later indented prose", () => {
  const input = [
    'See <a title="a > b"',
    '  href="https://example.com"',
    '  target="_blank">link</a>.',
    "",
    "  Indented paragraph after.",
  ].join("\n");

  const expected = [
    'See <a title="a > b"',
    '  href="https://example.com"',
    '  target="_blank">link</a>.',
    "",
    "\u00A0\u00A0Indented paragraph after.",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);

  const html = renderMarkdown(expected);
  assert.match(
    html,
    /<p>See <a title="a &gt; b" href="https:\/\/example\.com" target="_blank">link<\/a>\.<\/p>/,
  );
});

test("inline code spans and math comparisons do not trigger multi-line HTML open tag mode", () => {
  const input = [
    'Use `<a href="https://example.com"` in docs.',
    "  Indented line after code span.",
    "",
    "When x<y",
    "  Indented line after math.",
  ].join("\n");

  const expected = [
    'Use `<a href="https://example.com"` in docs.',
    "\u00A0\u00A0Indented line after code span.",
    "",
    "When x<y",
    "\u00A0\u00A0Indented line after math.",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("multi-line open tags opened on the same line as an HTML block close stay raw", () => {
  const input = [
    "<style>.a{color:red}</style><a",
    '  href="https://example.com"',
    '  class="card">Link</a>',
    "",
    "<!-- note",
    '  end --><a class="x"',
    '  href="https://example.com">Ok</a>',
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), input);
});

test("aborted multi-line open tag on stray < resets standalone state", () => {
  const input = ['<a class="card"', "  stray <", "<span>", "  indented"].join(
    "\n",
  );

  const expected = [
    '<a class="card"',
    "  stray <",
    "<span>",
    "\u00A0\u00A0indented",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("suyniem-card-2025 meta bar renders without NBSP, empty paragraphs, or code blocks (chua-di-qua-doi-toi)", () => {
  const input = [
    '<div class="suyniem-card-2025">',
    '  <article class="card">',
    "",
    '   <div class="meta">',
    '      <div class="date" itemprop="datePublished" content="2026-10-16">',
    "",
    "",
    "THỨ BA, 17/11/2026 — Tuần XXXIII Mùa Thường Niên",
    "      </div>",
    '      <span class="gospel-popup" tabindex="0">Xem Tin Mừng (Lc 19,1-10)',
    '        <span class="gospel-content">',
    "",
    "",
    "<sup>1</sup> Khi ấy, Đức Giê-su vào Giê-ri-khô, đi ngang qua thành phố ấy.",
    "",
    "   </span>",
    "      </span>",
    "    </div>",
    "  </article>",
    "</div>",
  ].join("\n");

  const preprocessed = preserveMarkdownWhitespace(input);
  assert.doesNotMatch(preprocessed, /\u00A0/);

  const html = renderMarkdown(preprocessed);
  assert.doesNotMatch(html, /\u00A0/);
  assert.doesNotMatch(html, /<pre><code/);
  assert.doesNotMatch(html, /<p><\/p>/);
  assert.match(
    html,
    /<div class="meta">\s*<div class="date"[^>]*>\s*<p>THỨ BA, 17\/11\/2026 — Tuần XXXIII Mùa Thường Niên<\/p>\s*<\/div>\s*<span class="gospel-popup" tabindex="0">Xem Tin Mừng \(Lc 19,1-10\)\s*<span class="gospel-content">\s*<p><sup>1<\/sup>/,
  );
});

test("indented closing label and multi-line img render cleanly without NBSP or code blocks (tu-xa-da-minh-bo-to)", () => {
  const input = [
    '  <div class="lb-overlay">',
    "",
    "   <label",
    '          for="img5"',
    '          class="lb-close"',
    '          aria-label="Đóng ảnh"',
    "        >",
    "          ×",
    "        </label>",
    "   <img",
    '          src="/api/media/file/photo.jpg"',
    '          alt="Photo">',
    " </div>",
  ].join("\n");

  const preprocessed = preserveMarkdownWhitespace(input);
  assert.doesNotMatch(preprocessed, /\u00A0<\/label>/);
  assert.doesNotMatch(preprocessed, /\u00A0<img/);

  const html = renderMarkdown(preprocessed);
  assert.doesNotMatch(html, /<pre><code/);
  assert.doesNotMatch(html, /&lt;img/);
  assert.match(
    html,
    /<label for="img5" class="lb-close"[^>]*>[\s\S]*×\s*<\/label>/,
  );
  assert.match(
    html,
    /<img src="\/api\/media\/file\/photo\.jpg" alt="Photo"\/>/,
  );
});

test("indented blockquote and meta tags after blank lines or standalone tags render as real HTML", () => {
  const quoteInput = [
    "      </p>",
    "  ",
    '     <blockquote class="quote">',
    "Ngài nói về hòa bình.",
    "      </blockquote>",
  ].join("\n");

  const quoteHtml = renderMarkdown(preserveMarkdownWhitespace(quoteInput));
  assert.doesNotMatch(quoteHtml, /\u00A0/);
  assert.doesNotMatch(quoteHtml, /<pre><code/);
  assert.match(
    quoteHtml,
    /<blockquote class="quote">\s*Ngài nói về hòa bình\.\s*<\/blockquote>/,
  );

  const metaInput = [
    '   <meta itemprop="url"',
    '          content="/api/media/file/cover.jpg">',
    '    <meta itemprop="width" content="600">',
    '    <meta itemprop="height" content="400">',
  ].join("\n");

  const metaHtml = renderMarkdown(preserveMarkdownWhitespace(metaInput));
  assert.doesNotMatch(metaHtml, /\u00A0/);
  assert.doesNotMatch(metaHtml, /<pre><code/);
  assert.match(metaHtml, /<meta itemProp="width" content="600"\/>/);
  assert.match(metaHtml, /<meta itemProp="height" content="400"\/>/);
});

test("indented heading and paragraph HTML after closing </p> render without NBSP or code blocks", () => {
  const input = [
    "Đoạn kết thúc bằng thẻ đóng.</p>",
    "      <h2><strong>Tin vui</strong></h2>",
    "      <p>Cuộc sống không đơn giản chỉ là một chuỗi các sự kiện.</p>",
    "    </article>",
  ].join("\n");

  const html = renderMarkdown(preserveMarkdownWhitespace(input));
  assert.doesNotMatch(html, /\u00A0/);
  assert.doesNotMatch(html, /<pre><code/);
  assert.match(html, /<h2><strong>Tin vui<\/strong><\/h2>/);
  assert.match(
    html,
    /<p>Cuộc sống không đơn giản chỉ là một chuỗi các sự kiện\.<\/p>/,
  );
});
