import { NextResponse } from "next/server";
import { isLocale } from "@/i18n/routing";
import { getMenuCategoryPosts } from "@/utils/menu-category-posts";

export const revalidate = 60;

// Rendered on first request, then served from the ISR cache and the CDN.
export function generateStaticParams(): { locale: string }[] {
  return [];
}

/**
 * Without this Next lets a shared cache serve an old copy for up to a year.
 * Edits revalidate Next's cache but not the CDN, so its copy must expire soon.
 */
const CACHE_CONTROL =
  "public, max-age=0, s-maxage=60, stale-while-revalidate=60";

/**
 * Latest posts of every mega-menu category. The menu asks for them when it
 * opens, so pages do not carry about 45 KB of posts that few visitors look at.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale } = await params;
  if (!isLocale(locale)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json(await getMenuCategoryPosts(locale), {
    headers: { "Cache-Control": CACHE_CONTROL },
  });
}
