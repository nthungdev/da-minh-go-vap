import type { Media } from "@/payload-types";

/**
 * Below this size an uploaded logo has no drawing in it. The current CMS logo
 * is a 443-byte SVG with an empty `<g>`, which leaves a hole in the header.
 */
const MIN_LOGO_BYTES = 1024;

/**
 * URL of the Site Settings logo, or undefined when the logo is missing or
 * blank and the caller must show the bundled emblem.
 */
export function getUploadedLogoUrl(
  logo?: Pick<Media, "url" | "filesize"> | null,
): string | undefined {
  if (!logo?.url || (logo.filesize ?? 0) < MIN_LOGO_BYTES) return undefined;
  return logo.url;
}
