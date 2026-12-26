import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { getMenuIconSrc, MENU_ICON_OPTIONS } from "./menu-icons.ts";

/** The menu shows about a dozen icons, so each one must stay small. */
const MAX_ICON_BYTES = 12_000;

describe("getMenuIconSrc", () => {
  for (const { value } of MENU_ICON_OPTIONS) {
    it(`points ${value} at a small file that exists`, () => {
      const file = path.join("public", getMenuIconSrc(value));

      assert.ok(fs.statSync(file).size <= MAX_ICON_BYTES);
    });
  }

  it("returns null without an icon name", () => {
    assert.equal(getMenuIconSrc(null), null);
    assert.equal(getMenuIconSrc(""), null);
  });
});
