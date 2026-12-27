import assert from "node:assert/strict";
import test from "node:test";
import { getUploadedLogoUrl } from "./brand-logo.ts";

test("getUploadedLogoUrl returns the URL of a real logo", () => {
  assert.equal(
    getUploadedLogoUrl({ url: "/logo.webp", filesize: 30_504 }),
    "/logo.webp",
  );
});

test("getUploadedLogoUrl rejects missing and blank logos", () => {
  assert.equal(getUploadedLogoUrl(null), undefined);
  assert.equal(getUploadedLogoUrl({ url: null, filesize: 30_504 }), undefined);
  assert.equal(getUploadedLogoUrl({ url: "/blank.svg" }), undefined);
  assert.equal(
    getUploadedLogoUrl({ url: "/blank.svg", filesize: 443 }),
    undefined,
  );
});
