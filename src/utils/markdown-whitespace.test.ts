import assert from "node:assert/strict";
import test from "node:test";
import { preserveMarkdownWhitespace } from "./markdown-whitespace.ts";

test("dedents 4+ space structural HTML block tags after blank lines and paragraphs", () => {
  const input = [
    '<div class="article">',
    "",
    "  Paragraph before closing div.",
    "      </div>",
    "",
    '     <blockquote class="quote">',
    "Ngài nói về hòa bình.",
    "      </blockquote>",
    "",
    '    <meta itemprop="width" content="600">',
    '    <meta itemprop="height" content="400">',
  ].join("\n");

  const expected = [
    '<div class="article">',
    "",
    "\u00A0\u00A0Paragraph before closing div.",
    "</div>",
    "",
    '<blockquote class="quote">',
    "Ngài nói về hòa bình.",
    "      </blockquote>",
    "",
    '<meta itemprop="width" content="600">',
    '    <meta itemprop="height" content="400">',
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("keeps indented non-block closing tags and structural inline tags free of NBSP inside paragraphs", () => {
  const input = [
    "Paragraph text.",
    "   </span>",
    "        </label>",
    "      </a>",
    " </b>(St 2,15)</span> ",
    "  <br>",
    "      <a",
    '        href="https://example.com"',
    '        target="_blank">',
    "        Link",
    "      </a>",
    "   <img",
    '     src="/api/media/file/photo.jpg"',
    '     alt="Photo">',
  ].join("\n");

  const expected = [
    "Paragraph text.",
    "   </span>",
    "        </label>",
    "      </a>",
    " </b>(St 2,15)</span> ",
    "  <br>",
    "      <a",
    '        href="https://example.com"',
    '        target="_blank">',
    "\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0Link",
    "      </a>",
    "   <img",
    '     src="/api/media/file/photo.jpg"',
    '     alt="Photo">',
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("dedents 4+ space attributed inline tags outside a paragraph to avoid indented code blocks", () => {
  const input = [
    "Intro.",
    "",
    '      <span class="gospel-popup" tabindex="0">Xem Tin Mừng</span>',
    "",
    '    <a href="https://example.com" target="_blank">Xem thêm</a>',
    "",
    "    <a",
    '      href="https://example.com/multi">',
    "      Multi-line link",
    "    </a>",
  ].join("\n");

  const expected = [
    "Intro.",
    "",
    '<span class="gospel-popup" tabindex="0">Xem Tin Mừng</span>',
    "",
    '<a href="https://example.com" target="_blank">Xem thêm</a>',
    "",
    "<a",
    '      href="https://example.com/multi">',
    "\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0Multi-line link",
    "    </a>",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("preserves leading indentation for plain prose, poetry, and inline-formatted phrasing tags", () => {
  const input = [
    "  Indented plain prose line.",
    "    Four-space poetry line.",
    " <sup>25</sup> Đứng gần thập giá Đức Giê-su.",
    "    <sup>4</sup>Phúc thay ai hiền lành.",
    "  <strong>Tài liệu tham khảo:</strong>",
    '  <b><span class="highlight">Trích dẫn</span></b>',
    "   <em>Ngày…tháng…năm…</em>",
    "     <i>“Hãy sám hối.”</i>",
    "    <a is less than b",
  ].join("\n");

  const expected = [
    "\u00A0\u00A0Indented plain prose line.",
    "\u00A0\u00A0\u00A0\u00A0Four-space poetry line.",
    "\u00A0<sup>25</sup> Đứng gần thập giá Đức Giê-su.",
    "\u00A0\u00A0\u00A0\u00A0<sup>4</sup>Phúc thay ai hiền lành.",
    "\u00A0\u00A0<strong>Tài liệu tham khảo:</strong>",
    '\u00A0\u00A0<b><span class="highlight">Trích dẫn</span></b>',
    "\u00A0\u00A0\u00A0<em>Ngày…tháng…năm…</em>",
    "\u00A0\u00A0\u00A0\u00A0\u00A0<i>“Hãy sám hối.”</i>",
    "\u00A0\u00A0\u00A0\u00A0<a is less than b",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), expected);
});

test("preserves list, footnote, and fenced code indentation around HTML tags", () => {
  const input = [
    "- Item one",
    "    <div>Inside list</div>",
    "",
    "[^1]: Footnote",
    "    <div>Inside footnote</div>",
    "",
    "```html",
    "      <div>Inside fence</div>",
    "```",
  ].join("\n");

  assert.equal(preserveMarkdownWhitespace(input), input);
});
