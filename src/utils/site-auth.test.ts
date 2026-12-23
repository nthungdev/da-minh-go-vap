import assert from "node:assert/strict";
import test from "node:test";
import {
  createSiteAuthToken,
  SITE_AUTH_MAX_AGE_SECONDS,
  verifySiteAuthToken,
} from "./site-auth.ts";

const SECRETS = { secret: "secret", user: "user", password: "password" };
const NOW = Date.UTC(2026, 0, 1);

async function issueToken(secrets = SECRETS) {
  const token = await createSiteAuthToken(secrets, NOW);
  assert.ok(token);
  return token;
}

test("a token is valid until its expiry", async () => {
  const token = await issueToken();
  const expiry = NOW + SITE_AUTH_MAX_AGE_SECONDS * 1000;
  assert.equal(await verifySiteAuthToken(token, SECRETS, NOW), true);
  assert.equal(await verifySiteAuthToken(token, SECRETS, expiry - 1), true);
  assert.equal(await verifySiteAuthToken(token, SECRETS, expiry), false);
});

test("forged and tampered tokens are rejected", async () => {
  const [expiresAt = "", signature = ""] = (await issueToken()).split(".");
  const flippedDigit = signature.startsWith("0") ? "1" : "0";
  for (const token of [
    "true",
    "",
    undefined,
    `${expiresAt}.`,
    `${expiresAt}.${"0".repeat(64)}`,
    `${expiresAt}.${flippedDigit}${signature.slice(1)}`,
    `${expiresAt}.${signature.slice(0, -2)}`,
    `${expiresAt}.${signature}00`,
    `${Number(expiresAt) + 1}.${signature}`,
    `0${expiresAt}.${signature}`,
  ]) {
    assert.equal(await verifySiteAuthToken(token, SECRETS, NOW), false, token);
  }
});

test("rotating the secret or the credentials revokes tokens", async () => {
  const token = await issueToken();
  for (const change of [
    { secret: "other" },
    { user: "other" },
    { password: "other" },
  ]) {
    const rotated = { ...SECRETS, ...change };
    assert.equal(await verifySiteAuthToken(token, rotated, NOW), false);
  }
});

test("missing configuration neither issues nor accepts tokens", async () => {
  const token = await issueToken();
  for (const name of ["secret", "user", "password"]) {
    const incomplete = { ...SECRETS, [name]: undefined };
    assert.equal(await createSiteAuthToken(incomplete, NOW), null);
    assert.equal(await verifySiteAuthToken(token, incomplete, NOW), false);
  }
});
