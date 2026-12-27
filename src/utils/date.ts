/**
 * Dates are shown in the parish's time zone. Without a fixed zone the server
 * (UTC) and the browser can print different days, and React then discards the
 * server-rendered page and renders it again on the client.
 */
export const SITE_TIME_ZONE = "Asia/Ho_Chi_Minh";

/** Formats a date with a long month name in English or Vietnamese. */
export function formatDate(date: Date, locale?: string) {
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: SITE_TIME_ZONE,
  }).format(date);
}

/** Formats a numeric date in English or Vietnamese. */
export function formatShortDate(date: Date, locale?: string) {
  return date.toLocaleDateString(locale === "en" ? "en-US" : "vi-VN", {
    timeZone: SITE_TIME_ZONE,
  });
}
