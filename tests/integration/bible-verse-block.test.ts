import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const source = fs.readFileSync(
  path.resolve(process.cwd(), "src/components/the-bible-verse.tsx"),
  "utf8",
);

test("bible verse block renders the attribution only when one is set", () => {
  assert.match(source, /\{currentVerse\.reference && \(\s*<cite\b/);
});

test("bible verse attribution uses the italic system serif", () => {
  const citeClasses = source
    .match(/<cite className="([^"]+)"/)?.[1]
    ?.split(" ");
  assert.ok(citeClasses?.includes("font-system-serif"));
  assert.ok(citeClasses?.includes("italic"));
});

test("bible verse divider points at an existing ornament asset", () => {
  const assetUrl = source.match(/bg-\[url\((\/svgs\/[^)]+)\)\]/)?.[1];
  assert.ok(assetUrl, "expected the divider to use an ornament from /svgs");
  assert.ok(
    fs.existsSync(path.join(process.cwd(), "public", assetUrl)),
    `expected public${assetUrl} to exist`,
  );
});
