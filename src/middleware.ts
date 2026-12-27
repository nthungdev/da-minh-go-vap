import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  isLocalizedPath,
  LOCALE_COOKIE,
  matchInternalPrefix,
  PUBLIC_PAGE_CACHE_CONTROL,
  SITE_AUTH_COOKIE,
  SITE_AUTHORIZED_HEADER,
} from "@/i18n/routing";
import {
  createSignInReturn,
  isSignInReturnFor,
  SIGN_IN_RETURN_COOKIE,
  SIGN_IN_RETURN_MAX_AGE_SECONDS,
} from "@/utils/sign-in-redirect";
import {
  createSiteAuthToken,
  SITE_AUTH_MAX_AGE_SECONDS,
  type SiteAuthSecrets,
  verifySiteAuthToken,
} from "@/utils/site-auth";
import { getRequestOrigin } from "@/utils/url";

const BASIC_AUTH_ENABLED = process.env.BASIC_AUTH_ENABLED === "true";
const AUTH_USER = process.env.AUTH_USER;
const AUTH_PASSWORD = process.env.AUTH_PASSWORD;

const SITE_AUTH_SECRETS: SiteAuthSecrets = {
  secret: process.env.PAYLOAD_SECRET,
  user: AUTH_USER,
  password: AUTH_PASSWORD,
};

const ENFORCE_BASIC_AUTH = false;

type BasicAuthResult = "challenge" | "grant" | null;

// save current url to "x-href" so that user can be redirected back after auth flow is done

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const origin = getRequestOrigin(request);

  // `/vi/...`, `/en-auth/...` etc. are internal routes. External requests for
  // them switch the locale cookie (never the site-auth cookie) and redirect to
  // the unprefixed public URL, so each page keeps a single public URL and the
  // auth variants stay behind the signature check below.
  const internalPrefix = matchInternalPrefix(pathname);
  if (internalPrefix.kind === "invalid") {
    return new NextResponse("Bad Request", { status: 400 });
  }
  if (internalPrefix.kind === "redirect") {
    // Built from nextUrl, not forwarded headers, so it stays on this host.
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = internalPrefix.pathname;
    const redirect = NextResponse.redirect(redirectUrl, 307);
    redirect.cookies.set(LOCALE_COOKIE, internalPrefix.locale, { path: "/" });
    return redirect;
  }

  const authResult = basicAuthCheck(request);
  if (authResult === "challenge") {
    return new NextResponse("Authentication required", {
      status: 401,
      headers: {
        "WWW-Authenticate": 'Basic realm="Secure Area"',
      },
    });
  }

  const href = `${origin}${pathname}${search}`;

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);
  requestHeaders.set("x-href", href);
  requestHeaders.set("x-origin", origin);

  // Always overwrite or remove the client's value: the rewrites trust it.
  const siteAuthToken = request.cookies.get(SITE_AUTH_COOKIE)?.value;
  const isSiteAuthorized = await verifySiteAuthToken(
    siteAuthToken,
    SITE_AUTH_SECRETS,
  );
  if (isSiteAuthorized) {
    requestHeaders.set(SITE_AUTHORIZED_HEADER, "true");
  } else {
    requestHeaders.delete(SITE_AUTHORIZED_HEADER);
  }

  // The locale rewrite itself happens in next.config (see buildLocaleRewrites).
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (isLocalizedPath(pathname)) {
    // Next only adds its ISR `s-maxage` header when none is set; keep shared
    // caches from storing a page whose locale depends on the cookie.
    response.headers.set("cache-control", PUBLIC_PAGE_CACHE_CONTROL);
  }

  if (BASIC_AUTH_ENABLED) {
    updateSignInReturn(request, response, isSiteAuthorized);
  }

  if (authResult === "grant") {
    const token = await createSiteAuthToken(SITE_AUTH_SECRETS);
    if (token) {
      response.cookies.set(SITE_AUTH_COOKIE, token, {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/",
        maxAge: SITE_AUTH_MAX_AGE_SECONDS,
      });
    } else {
      console.error(
        "Basic auth succeeded but no site-auth cookie was issued: PAYLOAD_SECRET is not set.",
      );
    }
  }

  response.headers.set("x-pathname", pathname);
  response.headers.set("x-href", href);
  response.headers.set("x-origin", origin);

  return response;
}

/**
 * Remembers the query string of the page a signed-out visitor requests, in case
 * it is gated: the page itself is static and passes only its path to
 * `/auth/basic`. Requesting the same page without a query forgets it, and so
 * does the first page after login. `/auth/basic` itself must not clear it:
 * Next applies cookies set here to the `cookies()` the page reads.
 */
function updateSignInReturn(
  request: NextRequest,
  response: NextResponse,
  isSiteAuthorized: boolean,
) {
  const { pathname, search } = request.nextUrl;
  if (!isLocalizedPath(pathname) || pathname.startsWith("/auth/basic")) return;

  const signInReturn = isSiteAuthorized
    ? null
    : createSignInReturn(pathname, search);
  if (signInReturn) {
    response.cookies.set(SIGN_IN_RETURN_COOKIE, signInReturn, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: SIGN_IN_RETURN_MAX_AGE_SECONDS,
    });
    return;
  }

  const previous = request.cookies.get(SIGN_IN_RETURN_COOKIE)?.value;
  const isObsolete = isSiteAuthorized
    ? previous !== undefined
    : isSignInReturnFor(previous, pathname);
  if (isObsolete) {
    response.cookies.delete(SIGN_IN_RETURN_COOKIE);
  }
}

/**
 * @returns "challenge" when credentials are required, "grant" when valid
 * credentials were sent to the auth route, otherwise null
 */
function basicAuthCheck(request: NextRequest): BasicAuthResult {
  if (!BASIC_AUTH_ENABLED) {
    return null;
  }

  const { pathname } = request.nextUrl;

  if (pathname.match(/^\/(admin|api)/)) {
    return null;
  }

  if (!(AUTH_USER && AUTH_PASSWORD)) {
    return pathname.startsWith("/auth/basic") || ENFORCE_BASIC_AUTH
      ? "challenge"
      : null;
  }

  const authHeader = request.headers.get("authorization");

  // Expected format: "Basic base64encoded(user:pass)"
  const expectedAuth = `Basic ${Buffer.from(`${AUTH_USER}:${AUTH_PASSWORD}`).toString("base64")}`;

  const passBasicAuth = authHeader === expectedAuth;
  const isAuthBasicRoute = pathname.startsWith("/auth/basic");

  if (isAuthBasicRoute && passBasicAuth) {
    return "grant";
  }

  if ((ENFORCE_BASIC_AUTH || isAuthBasicRoute) && !passBasicAuth) {
    return "challenge";
  }

  return null;
}

// Everything except API/admin routes and static assets. Exclusions match whole
// segments or exact files: every path the locale rewrite localizes must pass
// through here to get the `private` cache-control (see locale-routing test).
//
// Firebase App Hosting sends every response this matcher covers as `private`,
// whatever its `Cache-Control` says, so images in `public/` are excluded to let
// the CDN store them. Only image file names are: `/images/foo` is a page path.
export const config = {
  matcher: [
    {
      source:
        "/((?!(?:api|admin|_next/static|_next/image)(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$|manifest\\.webmanifest$|(?:images|svgs)/(?:[\\w-]+/)*[\\w-]+\\.(?:avif|gif|jpe?g|png|svg|webp)$).*)",
    },
  ],
};
