import type { NextConfig } from "next";

type HeaderRule = Awaited<
  ReturnType<NonNullable<NextConfig["headers"]>>
>[number];

/**
 * One hour in browsers and the CDN, then up to a day of serving the old file
 * while a new one is fetched. These files keep their name when they change, so
 * both times are short: a replaced file, or a 404 that is cached during a
 * rollout, is gone after a day at most.
 */
const PUBLIC_ASSET_CACHE_CONTROL =
  "public, max-age=3600, stale-while-revalidate=82800";

/** Folders in `public/` that pages load images from. */
const PUBLIC_ASSET_SOURCES = ["/images/:path*", "/svgs/:path*"];

/**
 * Cache headers for files in `public/`. Without them every page view asks the
 * app server for each menu icon again, and the CDN never stores them.
 */
export const PUBLIC_ASSET_CACHE_RULES: HeaderRule[] = PUBLIC_ASSET_SOURCES.map(
  (source) => ({
    source,
    headers: [{ key: "Cache-Control", value: PUBLIC_ASSET_CACHE_CONTROL }],
  }),
);
