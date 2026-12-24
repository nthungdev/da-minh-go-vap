/**
 * Holds the gated page a signed-out visitor asked for, with its query string.
 * Gated pages render statically and cannot read the query, so `/auth/basic`
 * only learns the path from `nextUrl`. The middleware sets this cookie.
 */
export const SIGN_IN_RETURN_COOKIE = "sign-in-return";

/** Time a visitor has to enter the password before the query is forgotten. */
export const SIGN_IN_RETURN_MAX_AGE_SECONDS = 10 * 60;

/** Keeps the encoded cookie well below browser and proxy header limits. */
const MAX_RETURN_COOKIE_LENGTH = 1500;

const PARSE_ORIGIN = "http://localhost";

function hasControlOrWhitespace(value: string): boolean {
  if (/\s/.test(value)) {
    return true;
  }
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) {
      return true;
    }
  }
  return false;
}

/**
 * Validates that a redirect URL is a safe internal relative path.
 *
 * Prevents open redirect attacks by ensuring the URL:
 * - is a string starting with a single `/`
 * - contains no backslashes, whitespace or control characters, which URL
 *   parsers convert to `/` or strip
 * - still has no `//` in its path once dot segments are resolved. `/.//host`
 *   parses to the path `//host`, and Next's client router navigates to that
 *   path string, which the browser reads as another host.
 *
 * @param url - The URL string to validate.
 * @returns true if safe internal relative path, false otherwise.
 */
export function isValidNextUrl(url: unknown): url is string {
  if (typeof url !== "string") {
    return false;
  }
  if (!url.startsWith("/") || url.startsWith("//")) {
    return false;
  }
  if (url.includes("\\") || hasControlOrWhitespace(url)) {
    return false;
  }

  try {
    const parsed = new URL(url, PARSE_ORIGIN);
    return parsed.origin === PARSE_ORIGIN && !parsed.pathname.includes("//");
  } catch {
    return false;
  }
}

/**
 * Value for the return cookie, or null when there is no query to remember or
 * the URL is unsafe or too long to store.
 */
export function createSignInReturn(
  pathname: string,
  search: string,
): string | null {
  const url = `${pathname}${search}`;
  const isStorable =
    search !== "" &&
    isValidNextUrl(url) &&
    encodeURIComponent(url).length <= MAX_RETURN_COOKIE_LENGTH;
  return isStorable ? url : null;
}

/** Whether the return cookie belongs to the given path, ignoring its query. */
export function isSignInReturnFor(
  signInReturn: string | undefined,
  pathname: string,
): signInReturn is string {
  return signInReturn?.split("?", 1)[0] === pathname;
}

/**
 * Picks where to send a visitor who just signed in.
 *
 * @param nextUrl - The raw `nextUrl` query parameter; an array when repeated.
 * @param signInReturn - The return cookie. It is client input too, so it is
 * validated and only used to add the query string to a matching `nextUrl`.
 * @returns A same-origin relative URL, `/` when `nextUrl` is not one.
 */
export function resolveSignInRedirect(
  nextUrl: unknown,
  signInReturn?: string,
): string {
  if (!isValidNextUrl(nextUrl)) {
    return "/";
  }
  const canRestoreQuery =
    isSignInReturnFor(signInReturn, nextUrl) && isValidNextUrl(signInReturn);
  return canRestoreQuery ? signInReturn : nextUrl;
}
