import type { MenuCategoryPosts } from "@/utils/menu-category-posts";

/** Public path of the mega-menu posts endpoint, relative to a locale. */
const MENU_POSTS_PATH = "/api/menu-posts";

/** How long a failed load is kept before the menu may try again. */
const RETRY_DELAY_MS = 10_000;

const pendingByLocale = new Map<string, Promise<MenuCategoryPosts>>();

async function fetchMenuCategoryPosts(
  locale: string,
): Promise<MenuCategoryPosts> {
  try {
    const response = await fetch(`${MENU_POSTS_PATH}/${locale}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.error("[loadMenuCategoryPosts] failed", error);
    // Keep this promise for a while. React asks for it again as soon as it
    // settles, so dropping it now would start a new request in an endless loop.
    setTimeout(() => pendingByLocale.delete(locale), RETRY_DELAY_MS);
    return {};
  }
}

/**
 * Loads the mega-menu posts once per locale and page load. Returns the same
 * promise on every call, as React's `use` requires.
 */
export function loadMenuCategoryPosts(
  locale: string,
): Promise<MenuCategoryPosts> {
  let pending = pendingByLocale.get(locale);
  if (!pending) {
    pending = fetchMenuCategoryPosts(locale);
    pendingByLocale.set(locale, pending);
  }
  return pending;
}
