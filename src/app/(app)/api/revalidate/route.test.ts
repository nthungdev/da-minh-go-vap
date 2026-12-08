import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as nodeModule from "node:module";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

type ResolveHook = (
  specifier: string,
  context: object,
  nextResolve: (specifier: string, context: object) => unknown,
) => unknown;

// Available in the Node runtime, but missing from the installed @types/node.
const { registerHooks } = nodeModule as unknown as {
  registerHooks: (hooks: { resolve: ResolveHook }) => void;
};

const srcRoot = new URL("../../../../", import.meta.url);

// node --test has no tsconfig path mapping, so resolve "@/..." to src/*.ts here.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = fileURLToPath(new URL(specifier.slice(2), srcRoot));
      for (const candidate of [`${base}.ts`, `${base}/index.ts`]) {
        if (existsSync(candidate)) {
          return nextResolve(pathToFileURL(candidate).href, context);
        }
      }
    }
    // ESM resolution needs the file extension that Next's bundler adds itself.
    if (specifier === "next/cache") {
      return nextResolve("next/cache.js", context);
    }
    return nextResolve(specifier, context);
  },
});

const { POST } = await import("./route.ts");

function request(secret?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (secret !== undefined) headers.set("x-revalidation-secret", secret);
  return new Request("http://localhost/api/revalidate", {
    method: "POST",
    headers,
    body: JSON.stringify({ path: "/" }),
  });
}

function withSecret(t: { after: (fn: () => void) => void }, value?: string) {
  const previous = process.env.REVALIDATION_SECRET;
  if (value === undefined) delete process.env.REVALIDATION_SECRET;
  else process.env.REVALIDATION_SECRET = value;
  t.after(() => {
    if (previous === undefined) delete process.env.REVALIDATION_SECRET;
    else process.env.REVALIDATION_SECRET = previous;
  });
}

test("returns 401 when REVALIDATION_SECRET is not configured", async (t) => {
  withSecret(t, undefined);
  const res = await POST(request("anything"));
  assert.equal(res.status, 401);
});

test("returns 401 when the header is missing", async (t) => {
  withSecret(t, "server-secret");
  const res = await POST(request());
  assert.equal(res.status, 401);
});

test("returns 401 for a wrong secret of any length", async (t) => {
  withSecret(t, "server-secret");
  for (const wrong of ["server-secreT", "short", "server-secret-but-longer"]) {
    const res = await POST(request(wrong));
    assert.equal(res.status, 401, `rejects ${wrong}`);
  }
});

test("accepts the matching secret past the auth check", async (t) => {
  withSecret(t, "server-secret");
  const res = await POST(
    new Request("http://localhost/api/revalidate", {
      method: "POST",
      headers: { "x-revalidation-secret": "server-secret" },
      body: "not json",
    }),
  );
  // A 400 for the body proves the secret check passed without touching the
  // Next cache, which needs a request context.
  assert.equal(res.status, 400);
});
