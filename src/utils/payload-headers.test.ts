import assert from "node:assert/strict";
import test from "node:test";
import { withPayload } from "@payloadcms/next/withPayload";
import type { NextConfig } from "next";
import { limitColorSchemeHintsToAdmin } from "./payload-headers.ts";

const HINT_VALUE = "Sec-CH-Prefers-Color-Scheme";
const ROBOTS_RULE = {
  source: "/:path*",
  headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
};

async function getRules(config: NextConfig) {
  return (await config.headers?.()) ?? [];
}

test("the hint headers Payload adds apply to /admin only", async () => {
  const payloadConfig = withPayload({ headers: async () => [ROBOTS_RULE] });
  const isHintRule = (rule: { headers: { value: string }[] }) =>
    rule.headers.some(({ value }) => value === HINT_VALUE);

  // Fails if Payload stops adding the rule, so the wrapper can be removed.
  assert.ok((await getRules(payloadConfig)).some(isHintRule));

  const rules = await getRules(limitColorSchemeHintsToAdmin(payloadConfig));
  const hintRules = rules.filter(isHintRule);
  assert.deepEqual(
    hintRules.map(({ source }) => source),
    ["/admin/:path*"],
  );
  assert.deepEqual(
    hintRules[0]?.headers
      .filter(({ value }) => value === HINT_VALUE)
      .map(({ key }) => key)
      .sort(),
    ["Accept-CH", "Critical-CH", "Vary"],
  );
});

test("other header rules keep their source", async () => {
  const rules = await getRules(
    limitColorSchemeHintsToAdmin(
      withPayload({ headers: async () => [ROBOTS_RULE] }),
    ),
  );
  assert.deepEqual(rules[0], ROBOTS_RULE);
});

test("headers that share a rule with the hints keep their source", async () => {
  // By default Payload puts X-Powered-By in the same rule as the hints.
  const rules = await getRules(limitColorSchemeHintsToAdmin(withPayload({})));
  assert.deepEqual(
    rules.map(({ source, headers }) => [source, headers.map(({ key }) => key)]),
    [
      ["/:path*", ["X-Powered-By"]],
      ["/admin/:path*", ["Accept-CH", "Vary", "Critical-CH"]],
    ],
  );
});

test("a Critical-CH rule for another hint is left alone", async () => {
  const rule = {
    source: "/:path*",
    headers: [{ key: "Critical-CH", value: "Sec-CH-UA-Model" }],
  };
  const config = limitColorSchemeHintsToAdmin({ headers: async () => [rule] });
  assert.deepEqual(await getRules(config), [rule]);
});

test("a config without headers is returned unchanged", () => {
  const config: NextConfig = { compress: true };
  assert.equal(limitColorSchemeHintsToAdmin(config), config);
});
