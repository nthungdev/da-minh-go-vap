import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  fetchPostsByContributor,
  fetchPostsByHiddenTags,
} from "@/actions/post";
import AppGridHeader from "@/components/app-grid-header";
import AppPage from "@/components/app-page";
import AppPostGridPaginated from "@/components/app-post-grid-async-paginated";
import type { Locale } from "@/i18n/config";
import { applyRouteLocale, type LocaleParams } from "@/i18n/server";
import { makeContributorPostsPath } from "@/utils/post";
import { getContributorDisplayName } from "@/utils/post-contributors";
import type { PaginatedPostsData } from "@/utils/post-pagination";
import { getContributorById } from "@/utils/post-server";
import {
  type PostsPageParams,
  type PostsPageSearchParams,
  parsePageNumber,
  parsePostsPageParams,
  resolvePostsPageTitle,
} from "@/utils/posts-page-params";
import { getServerOrigin } from "@/utils/url";

type Props = {
  params: Promise<LocaleParams>;
  searchParams: Promise<PostsPageSearchParams>;
};

/**
 * Resolves the `c` contributor's display name; 404s on a malformed or unknown id.
 */
async function resolveContributorName(
  params: PostsPageParams,
  locale: Locale,
): Promise<string | undefined> {
  if (params.invalid) notFound();
  if (!params.contributorId) return undefined;

  const contributor = await getContributorById(params.contributorId, locale);
  if (!contributor) notFound();
  return getContributorDisplayName(contributor) || undefined;
}

const pageSize = 12;

/**
 * Loads the requested page of posts so it is part of the HTML. Returns
 * undefined on failure; the grid then loads in the browser and offers a retry.
 */
async function loadPosts(
  params: PostsPageParams,
  page: number,
  locale: Locale,
): Promise<PaginatedPostsData | undefined> {
  const options = { limit: pageSize, page, locale };
  try {
    return params.contributorId
      ? await fetchPostsByContributor(params.contributorId, options)
      : await fetchPostsByHiddenTags(params.hiddenTags, options);
  } catch (error) {
    console.error("Failed to preload the posts page:", error);
    return undefined;
  }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const locale = applyRouteLocale((await props.params).locale);
  const [searchParams, t, origin] = await Promise.all([
    props.searchParams,
    getTranslations({ locale, namespace: "posts" }),
    getServerOrigin(),
  ]);

  const params = parsePostsPageParams(searchParams);
  const contributorName = await resolveContributorName(params, locale);
  // Without `c`, keep the layout's site-wide metadata as before
  if (!params.contributorId) return {};

  return {
    title: contributorName,
    description: contributorName
      ? t("byContributor", { name: contributorName })
      : undefined,
    // One canonical URL across page, `ti` and `ht` variants
    alternates: {
      canonical: `${origin}${makeContributorPostsPath(params.contributorId)}`,
    },
  };
}

// Dynamic: the hidden-tag, contributor and title filters come from the query string.
export default async function AppPostsPage(props: Props) {
  const locale = applyRouteLocale((await props.params).locale);
  const [searchParams, t] = await Promise.all([
    props.searchParams,
    getTranslations({ locale, namespace: "posts" }),
  ]);

  const params = parsePostsPageParams(searchParams);
  const contributorName = await resolveContributorName(params, locale);
  const title = resolvePostsPageTitle(params, contributorName, t("title"));
  const initialData = await loadPosts(
    params,
    parsePageNumber(searchParams.page),
    locale,
  );

  return (
    <AppPage className="min-h-screen space-y-8">
      <AppGridHeader text={title} as="h1" />
      {params.contributorId ? (
        <AppPostGridPaginated
          contributorId={params.contributorId}
          pageSize={pageSize}
          initialData={initialData}
          prioritizeLeadImage
        />
      ) : (
        <AppPostGridPaginated
          hiddenTags={params.hiddenTags}
          pageSize={pageSize}
          initialData={initialData}
          prioritizeLeadImage
        />
      )}
    </AppPage>
  );
}
