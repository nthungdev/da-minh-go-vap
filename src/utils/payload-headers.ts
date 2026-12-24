import type { NextConfig } from "next";

const ADMIN_SOURCE = "/admin/:path*";
const COLOR_SCHEME_HINT = "sec-ch-prefers-color-scheme";

function isColorSchemeHint({ value }: { value: string }): boolean {
  return value.toLowerCase() === COLOR_SCHEME_HINT;
}

/**
 * Limits the color scheme hint headers that `withPayload` adds to every path
 * (`Accept-CH`, `Critical-CH` and `Vary`) to the admin panel, the only place
 * that reads them. On public pages `Critical-CH` makes Chrome request the HTML
 * twice, and the `Vary` value stops the CDN from storing static files.
 *
 * @param config - The config returned by `withPayload`.
 * @returns The same config with the hint headers scoped to `/admin`. Other
 * headers keep their source, even when they share a rule with the hints.
 */
export function limitColorSchemeHintsToAdmin(config: NextConfig): NextConfig {
  const getHeaders = config.headers;
  if (!getHeaders) return config;

  return {
    ...config,
    async headers() {
      const rules = await getHeaders();
      return rules.flatMap((rule) => {
        const hints = rule.headers.filter(isColorSchemeHint);
        if (hints.length === 0) return [rule];

        const others = rule.headers.filter(
          (header) => !isColorSchemeHint(header),
        );
        const adminRule = { ...rule, source: ADMIN_SOURCE, headers: hints };
        return others.length > 0
          ? [{ ...rule, headers: others }, adminRule]
          : [adminRule];
      });
    },
  };
}
