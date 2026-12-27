import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { formatDate, formatShortDate } from "./date.ts";
import { formatSearchPostDate } from "./search.ts";

// 00:30 on 26 November in Vietnam, still 25 November in UTC and the Americas.
const afterMidnightInVietnam = new Date("2026-11-25T17:30:00.000Z");
const originalTimeZone = process.env.TZ;

describe("date formatting", () => {
  afterEach(() => {
    if (originalTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimeZone;
  });

  for (const timeZone of ["UTC", "Asia/Ho_Chi_Minh", "America/New_York"]) {
    it(`prints the day in Vietnam when the runtime is in ${timeZone}`, () => {
      process.env.TZ = timeZone;

      assert.equal(formatShortDate(afterMidnightInVietnam, "vi"), "26/11/2026");
      assert.equal(formatShortDate(afterMidnightInVietnam, "en"), "11/26/2026");
      assert.equal(
        formatDate(afterMidnightInVietnam, "en"),
        "November 26, 2026",
      );
      assert.equal(
        formatSearchPostDate(afterMidnightInVietnam, "en"),
        "Nov 26, 2026",
      );
    });
  }
});
