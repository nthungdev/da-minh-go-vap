import type { NextConfig } from "next";

const ADMIN_SOURCE = "/admin/:path*";
const COLOR_SCHEME_HINT_HEADER = "critical-ch";

/**
 * Limits the color scheme hint headers that `withPayload` adds to every path
 * (`Accept-CH`, `Critical-CH` and `Vary`) to the admin panel, the only place
 * that reads them. On public pages `Critical-CH` makes Chrome request the HTML
 * twice, and the `Vary` value stops the CDN from storing static files.
 *
 * @param config - The config returned by `withPayload`.
 * @returns The same config with the hint rule scoped to `/admin`.
 */
export function limitColorSchemeHintsToAdmin(config: NextConfig): NextConfig {
  const getHeaders = config.headers;
  if (!getHeaders) return config;

  return {
    ...config,
    async headers() {
      const rules = await getHeaders();
      return rules.map((rule) => {
        const isHintRule = rule.headers.some(
          ({ key }) => key.toLowerCase() === COLOR_SCHEME_HINT_HEADER,
        );
        return isHintRule ? { ...rule, source: ADMIN_SOURCE } : rule;
      });
    },
  };
}
