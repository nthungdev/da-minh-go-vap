const DEFAULT_CACHE_TAGS = [
  "pages",
  "posts",
  "globals",
  "navBar",
  "footer",
  "siteSettings",
  "hiddenTags",
  "searchTags",
] as const;

// Keep in sync with LOOPBACK_HOSTS in src/utils/env.ts, which rejects a plain-http
// NEXT_PUBLIC_BASE_URL in production at build time.
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/**
 * Whether sending the revalidation secret to `baseUrl` would expose it in
 * plaintext: plain `http://` to a non-loopback host in production.
 */
function isInsecureRevalidationTarget(baseUrl: string): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  try {
    const { protocol, hostname } = new URL(baseUrl);
    return protocol === "http:" && !LOOPBACK_HOSTS.has(hostname);
  } catch {
    // An unparseable URL fails in fetch below and is logged there.
    return false;
  }
}

export function isDataValid<T extends object>(
  data: string | T | null | undefined,
) {
  return !!data && typeof data !== "string";
}

/**
 * If the data is not an object, it's considered not existed.
 * This utility function is used to ensure that we only return valid data objects.
 * @param data
 */
export function getDataOrUndefined<T extends object>(
  data: string | T | null | undefined,
) {
  return isDataValid(data) ? data : null;
}

export function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Revalidates Next.js route and data cache tags for the given path.
 *
 * Calls the internal `/api/revalidate` endpoint with fallback to localhost or NEXT_PUBLIC_BASE_URL.
 *
 * @param path - The route path to revalidate.
 * @param tags - Cache tags to invalidate alongside the path.
 */
export async function revalidatePath(
  path: string,
  tags: readonly string[] = DEFAULT_CACHE_TAGS,
) {
  const baseUrl =
    process.env.NEXT_PUBLIC_BASE_URL ||
    `http://127.0.0.1:${process.env.PORT || 3000}`;
  const secret = process.env.REVALIDATION_SECRET;
  if (!secret) {
    console.error(
      "REVALIDATION_SECRET is not configured; skipping revalidation for path:",
      path,
    );
    return;
  }
  if (isInsecureRevalidationTarget(baseUrl)) {
    console.error(
      "Refusing to send REVALIDATION_SECRET over plain HTTP; skipping revalidation for path:",
      path,
      "base URL:",
      baseUrl,
    );
    return;
  }

  try {
    const res = await fetch(`${baseUrl}/api/revalidate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-revalidation-secret": secret,
      },
      body: JSON.stringify({ path, tags }),
    });
    if (!res.ok) {
      console.error(
        `Failed to revalidate path "${path}": received status ${res.status} (${res.statusText})`,
      );
    }
  } catch (err) {
    console.error("Failed to revalidate path:", path, err);
  }
}
