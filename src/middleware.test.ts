import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as nodeModule from "node:module";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildLocaleRewrites } from "./i18n/routing.ts";
import { createSiteAuthToken } from "./utils/site-auth.ts";

type ResolveHook = (
  specifier: string,
  context: object,
  nextResolve: (specifier: string, context: object) => unknown,
) => unknown;

// Available in the Node runtime, but missing from the installed @types/node.
const { registerHooks } = nodeModule as unknown as {
  registerHooks: (hooks: { resolve: ResolveHook }) => void;
};

// node --test has no tsconfig path mapping, so resolve "@/..." to src/*.ts here.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = fileURLToPath(
        new URL(specifier.slice(2), new URL("./", import.meta.url)),
      );
      const candidate = `${base}.ts`;
      if (existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    // ESM resolution needs the file extension that Next's bundler adds itself.
    if (specifier === "next/server" || specifier === "next/headers") {
      return nextResolve(`${specifier}.js`, context);
    }
    return nextResolve(specifier, context);
  },
});

const SECRETS = { secret: "secret", user: "user", password: "password" };
process.env.PAYLOAD_SECRET = SECRETS.secret;
process.env.AUTH_USER = SECRETS.user;
process.env.AUTH_PASSWORD = SECRETS.password;

type MiddlewareModule = typeof import("./middleware.ts");
const { NextRequest } = await import("next/server.js");

// The middleware reads its settings once, so load one copy per setting.
async function loadMiddleware(isEnabled: boolean) {
  process.env.BASIC_AUTH_ENABLED = String(isEnabled);
  const module: MiddlewareModule = await import(
    `./middleware.ts?basic-auth=${isEnabled}`
  );
  return module.middleware;
}

const middlewareBySetting = {
  enabled: await loadMiddleware(true),
  disabled: await loadMiddleware(false),
};

type Setting = keyof typeof middlewareBySetting;

function run(setting: Setting, path: string, headers: HeadersInit = {}) {
  const request = new NextRequest(`http://localhost${path}`, { headers });
  return middlewareBySetting[setting](request);
}

/** Destination the config rewrites pick for "/" after the middleware ran. */
function resolveSegment(
  response: Response,
  locale?: string,
): string | undefined {
  // Next drops request headers that are missing from the override list.
  const overrides = response.headers.get("x-middleware-override-headers") ?? "";
  const forwardedHeader = (name: string) =>
    overrides.split(",").includes(name)
      ? response.headers.get(`x-middleware-request-${name}`)
      : null;
  const rule = buildLocaleRewrites().find(
    ({ source, has }) =>
      source === "/" &&
      (has ?? []).every((condition) => {
        if (condition.type === "header") {
          return forwardedHeader(condition.key) === condition.value;
        }
        return condition.type === "cookie" && condition.value === locale;
      }),
  );
  return rule?.destination;
}

async function issueToken(now?: number) {
  const token = await createSiteAuthToken(SECRETS, now);
  assert.ok(token);
  return token;
}

const basicAuth = (credentials: string) => ({
  authorization: `Basic ${Buffer.from(credentials).toString("base64")}`,
});

for (const setting of ["enabled", "disabled"] as const) {
  test(`basic auth ${setting}: unverified cookies never select the auth segment`, async () => {
    const valid = await issueToken();
    const expired = await issueToken(Date.UTC(2020, 0, 1));
    const tampered = `${valid.slice(0, -1)}${valid.endsWith("0") ? "1" : "0"}`;
    for (const value of ["true", tampered, expired]) {
      const cookie = `x-site-auth=${value}`;
      const vi = await run(setting, "/private", { cookie });
      assert.equal(resolveSegment(vi), "/vi", value);
      const en = await run(setting, "/private", {
        cookie: `locale=en; ${cookie}`,
      });
      assert.equal(resolveSegment(en, "en"), "/en", value);
    }
  });

  test(`basic auth ${setting}: a client-sent authorized header is removed`, async () => {
    const response = await run(setting, "/private", {
      "X-Site-Authorized": "true",
    });
    assert.equal(resolveSegment(response), "/vi");
  });

  test(`basic auth ${setting}: encoded auth prefixes redirect`, async () => {
    for (const path of ["/%76i-auth/x.pdf", "/vi%2Dauth/x.pdf"]) {
      const response = await run(setting, path, {
        cookie: "x-site-auth=true",
      });
      assert.equal(response.status, 307, path);
      assert.equal(response.headers.get("location"), "http://localhost/x.pdf");
    }
  });
}

test("a login issues a cookie that selects the auth segment", async () => {
  const login = await run("enabled", "/auth/basic", basicAuth("user:password"));
  const setCookie = login.headers.get("set-cookie") ?? "";
  assert.match(setCookie, /Max-Age=2592000/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  const [cookie = ""] = setCookie.split(";");
  assert.notEqual(cookie, "x-site-auth=true");

  const vi = await run("enabled", "/private", { cookie });
  assert.equal(resolveSegment(vi), "/vi-auth");
  const en = await run("enabled", "/private", {
    cookie: `${cookie}; locale=en`,
  });
  assert.equal(resolveSegment(en, "en"), "/en-auth");
});

test("wrong or missing credentials are challenged without a cookie", async () => {
  const attempts: Record<string, string>[] = [
    {},
    { cookie: "x-site-auth=true" },
    basicAuth("user:nope"),
  ];
  for (const headers of attempts) {
    const response = await run("enabled", "/auth/basic", headers);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("set-cookie"), null);
  }
});

test("no cookie is issued while basic auth is disabled", async () => {
  const response = await run(
    "disabled",
    "/auth/basic",
    basicAuth("user:password"),
  );
  assert.equal(response.headers.get("set-cookie"), null);
});

test("a login that cannot issue a cookie logs an error", async (t) => {
  delete process.env.PAYLOAD_SECRET;
  process.env.BASIC_AUTH_ENABLED = "true";
  t.after(() => {
    process.env.PAYLOAD_SECRET = SECRETS.secret;
  });
  const { middleware }: MiddlewareModule = await import(
    "./middleware.ts?missing-secret" as string
  );
  const logError = t.mock.method(console, "error", () => undefined);

  const response = await middleware(
    new NextRequest("http://localhost/auth/basic", {
      headers: basicAuth("user:password"),
    }),
  );

  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal(logError.mock.callCount(), 1);
  assert.match(String(logError.mock.calls[0]?.arguments[0]), /PAYLOAD_SECRET/);
});

function returnCookie(response: Response): string | undefined {
  return response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("sign-in-return="));
}

test("a signed-out request with a query remembers it for the login", async () => {
  const response = await run("enabled", "/private?a=1&b=x%20y");
  const cookie = returnCookie(response) ?? "";
  const [pair = ""] = cookie.split(";");
  assert.equal(decodeURIComponent(pair), "sign-in-return=/private?a=1&b=x%20y");
  assert.match(cookie, /Max-Age=600/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
});

test("requests that need no return URL do not set one", async () => {
  const authorized = { cookie: `x-site-auth=${await issueToken()}` };
  const responses = [
    await run("enabled", "/private"),
    await run("enabled", "/private?a=1", authorized),
    await run("disabled", "/private?a=1"),
    await run("enabled", "/file.pdf?a=1"),
    await run(
      "enabled",
      "/auth/basic?nextUrl=/private",
      basicAuth("user:password"),
    ),
  ];
  for (const response of responses) {
    assert.equal(returnCookie(response), undefined);
  }
});

test("requesting the page without a query forgets the earlier one", async () => {
  const cookie = `sign-in-return=${encodeURIComponent("/private?a=1")}`;
  const samePage = await run("enabled", "/private", { cookie });
  assert.match(returnCookie(samePage) ?? "", /^sign-in-return=;/);
  const otherPage = await run("enabled", "/other", { cookie });
  assert.equal(returnCookie(otherPage), undefined);
});

test("the first signed-in page forgets the remembered query", async () => {
  const remembered = `sign-in-return=${encodeURIComponent("/private?a=1")}`;
  const cookie = `x-site-auth=${await issueToken()}; ${remembered}`;
  for (const path of ["/private?a=1", "/other"]) {
    const response = await run("enabled", path, { cookie });
    assert.match(returnCookie(response) ?? "", /^sign-in-return=;/, path);
  }

  // The login page still has to read it.
  const login = await run("enabled", "/auth/basic?nextUrl=/private", {
    ...basicAuth("user:password"),
    cookie: remembered,
  });
  assert.equal(returnCookie(login), undefined);
});
