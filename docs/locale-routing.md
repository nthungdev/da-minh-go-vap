# Locale routing and page caching

Public URLs carry no locale (`/posts/abc`, never `/en/posts/abc`). The locale comes from the `locale` cookie, which the locale switcher sets. Each locale is rendered and cached as its own static (ISR) page.

## Request flow

1. `src/middleware.ts` runs first:
   - External requests to an internal prefix (`/vi/...`, `/en/...`, `/vi-auth/...`, `/en-auth/...`) get a `307` to the unprefixed URL on the same host. For a locale prefix it also sets the `locale` cookie, never the site-auth cookie. Every page therefore has exactly one public URL.
   - The prefix is percent-decoded and lowercased before the check, because Next decodes route params: `/%76i-auth/a.pdf` and `/VI-AUTH/x` are redirected too. A first segment that cannot be decoded, or that hides an internal segment behind an encoded `/`, gets a `400`.
   - The middleware matcher excludes only whole segments (`api`, `admin`, `_next/static`, `_next/image`), exact static files, and image files under `/images` and `/svgs`. App Hosting sends every response the middleware covers as `private`, so the CDN stores a file only when it is excluded. Every path the rewrite localizes therefore passes through the middleware. `src/i18n/routing.test.ts` checks this.
   - It verifies the signed `x-site-auth` cookie and sets the request header `x-site-authorized: true` when the signature and expiry are valid. Otherwise it removes that header, including one sent by the client. The rewrites match this header because they cannot check a signature. Stripping a forged cookie would not work: Next matches `has` cookies against the cookies it parsed before the middleware ran.
   - It sets `x-pathname`, `x-href` and `x-origin` and handles basic auth, as before.
   - It sets `cache-control: private, no-cache, no-store, max-age=0, must-revalidate` on public pages.
2. Rewrites in `next.config.ts` (`buildLocaleRewrites()` in `src/i18n/routing.ts`) map `/foo` to the internal route `/{segment}/foo`:

   | Request after the middleware                         | Segment   |
   | ---------------------------------------------------- | --------- |
   | `locale=en` cookie, `x-site-authorized: true` header | `en-auth` |
   | `x-site-authorized: true` header                     | `vi-auth` |
   | `locale=en` cookie                                   | `en`      |
   | none, or any other `locale` value                    | `vi`      |

3. `src/app/(app)/[locale]/...` renders the page. `applyRouteLocale()` (`src/i18n/server.ts`) validates the segment and calls next-intl's `setRequestLocale`. `src/i18n/request.ts` then reads the locale from `requestLocale` rather than from cookies.

The rewrite lives in `next.config` rather than in the middleware for a specific reason. Next 15 decides whether a request may use the ISR cache by matching the URL against the route's pattern, and it re-applies only config rewrites before that match. After a middleware rewrite, `/posts/abc` does not match `/[locale]/posts/[slug]`, so the page is rendered on every request.

## Caching

- Every route under `[locale]` exports `revalidate = 60`. The homepage is prerendered at build time for `en` and `vi`. Other pages, posts and tag pages render on their first request and are then served from Next's ISR cache.
- A warm response carries `x-nextjs-cache: HIT` and does not query MongoDB. `MISS` means a first render. `STALE` means a cached page was served while it re-renders in the background.
- `payload.config.ts` configures MongoDB with `socketTimeoutMS` (default 30s, overridable via `MONGO_SOCKET_TIMEOUT_MS`) and `serverSelectionTimeoutMS` (10s) so a hung query fails instead of leaving an ISR background re-render stuck on `STALE`.
- `BlockRenderer` stamps the server preload time of the homepage's `TheLatestPosts` block (`initialPostsUpdatedAt`) and passes it as React Query's `initialDataUpdatedAt` with a 60s `staleTime`, so the browser refetches on mount when served ISR HTML is older than 60s.
- Responses stay `cache-control: private`. A CDN must not cache them, because one URL maps to two locales. Shared CDN caching would need the locale in the URL.
- Publishing calls `/api/revalidate`. That route validates the `x-revalidation-secret` header in constant time (`timingSafeEqual` on SHA-256 digests) and revalidates the path under every segment (`/vi/...`, `/en/...`, `/vi-auth/...`, `/en-auth/...`) along with the cache tags. Tags also invalidate cached pages that used the tagged queries, such as the navbar menu. `REVALIDATION_SECRET` is required when `NODE_ENV=production` (failing build/startup if missing); without it in non-production environments, saves log an error, skip revalidation, and pages stay stale until their ISR window expires. In production, `NEXT_PUBLIC_BASE_URL` must also use `https://` unless it points to a loopback host (`localhost`, `127.0.0.1`, `[::1]`)—enforced both at build/startup and at runtime in `revalidatePath`, which refuses to send `REVALIDATION_SECRET` over plain HTTP.
- `/posts` (the filter page) reads `searchParams`, so it renders on every request.

## Pages that require basic auth

Pages and posts with `requireHttpBasicAuth` cannot read cookies during a static render. Instead, visitors who hold a valid `x-site-auth` cookie are rewritten to the `*-auth` segment, which has its own cached copy. In other segments the page redirects to `/auth/basic?nextUrl=<path>`.

After login, `/auth/basic` redirects to `nextUrl` only when it is a same-origin relative path, otherwise to `/` (`resolveSignInRedirect()` in `src/utils/sign-in-redirect.ts`). A static page cannot read its query string, so `nextUrl` holds only the path. The middleware stores the full path and query in the `sign-in-return` cookie for 10 minutes when a signed-out visitor requests a page with a query string, and `/auth/basic` restores the query when the cookie's path equals `nextUrl`. The middleware clears the cookie on the first page requested after login. URLs longer than 1500 encoded characters are not stored.

The gate applies only when `BASIC_AUTH_ENABLED=true`. Otherwise flagged pages are served to everyone.

After a successful login at `/auth/basic`, the middleware sets `x-site-auth` to `<expiry>.<signature>` for 30 days. The signature is an HMAC-SHA256 keyed by `PAYLOAD_SECRET` over the expiry, `AUTH_USER` and `AUTH_PASSWORD` (`src/utils/site-auth.ts`). Changing any of the three revokes every issued cookie. Rotate `AUTH_PASSWORD` to revoke site-auth cookies without logging out admins.
