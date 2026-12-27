import { getLocale } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import { getSearchTags } from "@/payload/utils/search-tags-server";
import { getLogo } from "@/payload/utils/site-settings-server";
import { cn } from "@/utils/common";
import { getMenu } from "@/utils/menu";
import { getMenuCategoryPosts } from "@/utils/menu-category-posts";
import TheNavbarClient from "./the-navbar-client";

export default async function TheNavbar(
  props: React.HTMLAttributes<HTMLElement>,
) {
  const locale = await getLocale();
  // Not awaited: mega-menu posts stream to the client after the navbar shell.
  const categoryPostsPromise = getMenuCategoryPosts(locale as Locale);
  const [menu, logo, searchTags] = await Promise.all([
    getMenu(locale as Locale),
    getLogo(),
    getSearchTags(locale as Locale),
  ]);

  return (
    <header
      className={cn(
        "header-theme sticky top-0 z-50 w-full border-b border-border bg-surface text-foreground",
        // From `lg` the brand row scrolls away and only the menu row sticks.
        // Keyboard focus inside the brand row brings it back into view.
        "transition-[top] duration-200 motion-reduce:transition-none lg:-top-22 lg:has-[[data-brand-row]_:focus-visible]:top-0",
        props.className,
      )}
    >
      <TheNavbarClient
        menu={menu}
        logo={logo}
        categoryPostsPromise={categoryPostsPromise}
        searchTags={searchTags}
      />
    </header>
  );
}
