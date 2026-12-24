import assert from "node:assert/strict";
import test from "node:test";
import { BANNER_VIDEO_SIZE, getReservedVideoSize } from "./video-size.ts";

test("getReservedVideoSize uses the poster size", () => {
  assert.deepEqual(getReservedVideoSize({ width: 1280, height: 720 }), {
    width: 1280,
    height: 720,
  });
});

test("getReservedVideoSize falls back to the banner size", () => {
  for (const poster of [
    undefined,
    null,
    {},
    { width: 1280, height: null },
    { width: 0, height: 0 },
  ]) {
    assert.deepEqual(getReservedVideoSize(poster), BANNER_VIDEO_SIZE);
  }
});
