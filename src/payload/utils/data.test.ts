import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

const { revalidatePath } = await import("./data.ts");

/** Sets env vars for one test and restores the previous values afterwards. */
function withEnv(t: TestContext, values: Record<string, string | undefined>) {
  const env = process.env as Record<string, string | undefined>;
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, env[key]]),
  );
  const apply = (next: Record<string, string | undefined>) => {
    for (const [key, value] of Object.entries(next)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
  };
  apply(values);
  t.after(() => apply(previous));
}

function mockFetch(t: TestContext) {
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(url);
    return new Response(null, { status: 200 });
  });
  return urls;
}

test("skips revalidation when REVALIDATION_SECRET is missing", async (t) => {
  withEnv(t, { REVALIDATION_SECRET: undefined });
  t.mock.method(console, "error", () => {});
  const urls = mockFetch(t);
  await revalidatePath("/");
  assert.deepEqual(urls, []);
});

// Lookalike hosts and userinfo tricks must not pass the loopback check.
for (const baseUrl of [
  "http://dongdaminhgovap.org",
  "http://127.0.0.1.evil.com",
  "http://localhost@evil.com",
  "http://evil.com#@localhost",
]) {
  test(`refuses plain HTTP to ${baseUrl} in production`, async (t) => {
    withEnv(t, {
      NODE_ENV: "production",
      REVALIDATION_SECRET: "secret",
      NEXT_PUBLIC_BASE_URL: baseUrl,
    });
    const errors = t.mock.method(console, "error", () => {});
    const urls = mockFetch(t);
    await revalidatePath("/");
    assert.deepEqual(urls, []);
    assert.match(String(errors.mock.calls[0]?.arguments[0]), /plain HTTP/);
  });
}

for (const baseUrl of [
  "https://dongdaminhgovap.org",
  "http://127.0.0.1:3000",
  "http://localhost:3000",
]) {
  test(`sends the secret to ${baseUrl} in production`, async (t) => {
    withEnv(t, {
      NODE_ENV: "production",
      REVALIDATION_SECRET: "secret",
      NEXT_PUBLIC_BASE_URL: baseUrl,
    });
    const urls = mockFetch(t);
    await revalidatePath("/");
    assert.deepEqual(urls, [`${baseUrl}/api/revalidate`]);
  });
}

test("uses the loopback fallback when NEXT_PUBLIC_BASE_URL is unset", async (t) => {
  withEnv(t, {
    NODE_ENV: "production",
    REVALIDATION_SECRET: "secret",
    NEXT_PUBLIC_BASE_URL: undefined,
    PORT: "4000",
  });
  const urls = mockFetch(t);
  await revalidatePath("/");
  assert.deepEqual(urls, ["http://127.0.0.1:4000/api/revalidate"]);
});

test("allows plain HTTP to any host outside production", async (t) => {
  withEnv(t, {
    NODE_ENV: "development",
    REVALIDATION_SECRET: "secret",
    NEXT_PUBLIC_BASE_URL: "http://dev.example.test",
  });
  const urls = mockFetch(t);
  await revalidatePath("/");
  assert.deepEqual(urls, ["http://dev.example.test/api/revalidate"]);
});
