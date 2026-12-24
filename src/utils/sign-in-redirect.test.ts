import assert from "node:assert/strict";
import test from "node:test";
import {
  createSignInReturn,
  isValidNextUrl,
  resolveSignInRedirect,
} from "./sign-in-redirect.ts";

/** Reads `nextUrl` the way Next does: decoded once, an array when repeated. */
function parseNextUrl(query: string): string | string[] | undefined {
  const values = new URLSearchParams(query).getAll("nextUrl");
  return values.length > 1 ? values : values[0];
}

const unsafeQueries: Record<string, string[]> = {
  "absolute URLs": [
    "nextUrl=https://evil.example",
    "nextUrl=https%3A%2F%2Fevil.example",
    "nextUrl=HTTPS:evil.example",
    "nextUrl=javascript:alert(1)",
    "nextUrl=evil.example",
  ],
  "protocol-relative URLs": [
    "nextUrl=//evil.example",
    "nextUrl=///evil.example",
    "nextUrl=%2F%2Fevil.example",
  ],
  "backslash variants": [
    "nextUrl=/\\evil.example",
    "nextUrl=/%5Cevil.example",
    "nextUrl=%5C%5Cevil.example",
    "nextUrl=/.%2F%5Cevil.example",
  ],
  "dot segments that resolve to //": [
    "nextUrl=/.//evil.example",
    "nextUrl=/..//evil.example",
    "nextUrl=/x/..//evil.example",
    "nextUrl=/%252e//evil.example",
    "nextUrl=/x/%252E%252e//evil.example",
  ],
  "control characters and whitespace": [
    "nextUrl=/%09/evil.example",
    "nextUrl=/%0A/evil.example",
    "nextUrl=/%0D/evil.example",
    "nextUrl=/%0D%0ALocation:%20https://evil.example",
    "nextUrl=%09//evil.example",
    "nextUrl=/%00/evil.example",
    "nextUrl=/%1F/evil.example",
    "nextUrl=/%7F/evil.example",
    "nextUrl=/%C2%85/evil.example",
    "nextUrl=/+/evil.example",
  ],
  "repeated parameters": [
    "nextUrl=/gated&nextUrl=https://evil.example",
    "nextUrl=https://evil.example&nextUrl=/gated",
    "nextUrl=/gated&nextUrl=/gated",
  ],
  "locale-prefixed paths that leave // behind": [
    "nextUrl=/vi//evil.example",
    "nextUrl=/en/.//evil.example",
    "nextUrl=/vi-auth/%2Fevil.example",
  ],
  "missing values": ["", "nextUrl="],
};

for (const [name, queries] of Object.entries(unsafeQueries)) {
  test(`sign-in falls back to / for ${name}`, () => {
    for (const query of queries) {
      assert.equal(resolveSignInRedirect(parseNextUrl(query)), "/", query);
    }
  });
}

test("sign-in keeps same-origin relative paths unchanged", () => {
  const paths = [
    "/",
    "/gated",
    "/posts/gated-post",
    "/en/gated?a=1",
    "/nhóm",
    "/gated?a=1&b=x%20y#part",
    "/gated?from=https://example.com//a",
    // Double-encoded slashes stay encoded, so they are part of a path segment.
    "/%2Fevil.example",
  ];
  for (const path of paths) {
    const query = `nextUrl=${encodeURIComponent(path)}`;
    assert.equal(resolveSignInRedirect(parseNextUrl(query)), path);
  }
});

test("every accepted path stays on the site after normalization", () => {
  const segments = ["", ".", "..", "%2e", "%2E%2e", "x", "evil.example", "vi"];
  for (const a of segments) {
    for (const b of segments) {
      for (const c of segments) {
        const url = `/${a}/${b}/${c}`;
        if (!isValidNextUrl(url)) continue;
        // Next's client router navigates to the normalized path string.
        const { pathname } = new URL(url, "https://site.example");
        const { origin } = new URL(pathname, "https://site.example");
        assert.equal(origin, "https://site.example", url);
      }
    }
  }
});

test("sign-in restores the query only for the page in nextUrl", () => {
  assert.equal(
    resolveSignInRedirect("/gated", "/gated?a=1&b=x%20y"),
    "/gated?a=1&b=x%20y",
  );
  assert.equal(resolveSignInRedirect("/other", "/gated?a=1"), "/other");
  assert.equal(resolveSignInRedirect("/gated?c=3", "/gated?a=1"), "/gated?c=3");
});

test("a forged return cookie cannot change the destination", () => {
  for (const cookie of [
    "https://evil.example",
    "//evil.example?a=1",
    "/gated?\t//evil.example",
    "",
  ]) {
    assert.equal(resolveSignInRedirect("/gated", cookie), "/gated", cookie);
    assert.equal(resolveSignInRedirect(cookie, cookie), "/", cookie);
  }
});

test("only safe URLs with a query of reasonable length are stored", () => {
  assert.equal(createSignInReturn("/gated", "?a=1"), "/gated?a=1");
  assert.equal(createSignInReturn("/gated", ""), null);
  assert.equal(createSignInReturn("//evil.example", "?a=1"), null);
  assert.equal(createSignInReturn("/gated", `?a=${"x".repeat(2000)}`), null);
});
