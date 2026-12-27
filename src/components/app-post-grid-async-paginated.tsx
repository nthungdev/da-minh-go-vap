"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Suspense, useCallback, useRef, useState } from "react";
import {
  fetchPostsByContributor,
  fetchPostsByHiddenTags,
  fetchPostsByPublicTag,
} from "@/actions/post";
import AppPostGrid from "@/components/app-post-grid";
import { PostQueryFeedback } from "@/components/app-post-grid-async";
import PaginationPanel from "@/components/pagination-panel";
import type { AppPost } from "@/definitions";
import type { Locale } from "@/i18n/config";
import { cn } from "@/utils/common";
import {
  buildPaginatedPostsInitialData,
  type PaginatedPostsData,
  shouldHidePagination,
} from "@/utils/post-pagination";
import AppPostGridSkeleton from "./app-post-grid-skeleton";

const DEFAULT_PAGE_SIZE = 12;

type BasePostGridPaginatedProps = {
  pageSize?: number;
  className?: string;
  skipSlug?: string;
  posts?: AppPost[];
  initialData?: PaginatedPostsData;
  hidePostTitles?: boolean;
  /** Set when this grid opens the page: its first image then loads at once. */
  prioritizeLeadImage?: boolean;
  /**
   * If true (default), synchronizes the current page with URL search params (e.g. ?page=2).
   */
  syncWithQueryParam?: boolean;
  /**
   * Query parameter name to bind to (defaults to "page").
   */
  queryParamName?: string;
};

type AppPostGridPaginatedProps = BasePostGridPaginatedProps &
  (
    | {
        hiddenTags: string[];
        publicTag?: never;
        contributorId?: never;
      }
    | {
        hiddenTags?: never;
        publicTag: string;
        contributorId?: never;
      }
    | {
        hiddenTags?: never;
        publicTag?: never;
        contributorId: string;
      }
  );

function resolveActivePage(
  syncWithQueryParam: boolean,
  queryPage: string | null | undefined,
  localPage: number,
): number {
  if (!syncWithQueryParam) return localPage;
  const parsedQueryPage = queryPage ? Number.parseInt(queryPage, 10) : 1;
  return !Number.isNaN(parsedQueryPage) && parsedQueryPage > 0
    ? parsedQueryPage
    : 1;
}

function buildPostGridQueryOptions(params: {
  publicTag?: string;
  hiddenTags?: string[];
  contributorId?: string;
  page: number;
  locale: Locale;
  skipSlug?: string;
  pageSize: number;
}) {
  const {
    publicTag,
    hiddenTags,
    contributorId,
    page,
    locale,
    skipSlug,
    pageSize,
  } = params;

  if (contributorId !== undefined) {
    return {
      queryKey: [
        "fetchPostsByContributor",
        contributorId,
        page,
        locale,
        skipSlug,
        pageSize,
      ],
      queryFn: () =>
        fetchPostsByContributor(contributorId, {
          limit: pageSize,
          page,
          skipSlug,
          locale,
        }),
    };
  }

  if (publicTag === undefined) {
    return {
      queryKey: [
        "fetchPostsByHiddenTags",
        hiddenTags,
        page,
        locale,
        skipSlug,
        pageSize,
      ],
      queryFn: () =>
        fetchPostsByHiddenTags(hiddenTags ?? [], {
          limit: pageSize,
          page,
          skipSlug,
          locale,
        }),
    };
  }

  return {
    queryKey: [
      "fetchPostsByPublicTag",
      publicTag,
      page,
      locale,
      skipSlug,
      pageSize,
    ],
    queryFn: () =>
      fetchPostsByPublicTag(publicTag, {
        limit: pageSize,
        page,
        skipSlug,
        locale,
      }),
  };
}

function scrollContainerIntoViewIfAboveFold(
  container: HTMLDivElement | null,
): void {
  if (!container) return;
  const rect = container.getBoundingClientRect();
  if (rect.top < 0) {
    container.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "start",
    });
  }
}

/**
 * Inner component to read searchParams and handle pagination state.
 */
function AppPostGridPaginatedContent(props: AppPostGridPaginatedProps) {
  const {
    pageSize = DEFAULT_PAGE_SIZE,
    posts: initialPosts,
    initialData,
    hidePostTitles,
    prioritizeLeadImage,
    hiddenTags,
    publicTag,
    contributorId,
    skipSlug,
    className,
    syncWithQueryParam = true,
    queryParamName = "page",
  } = props;

  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const containerRef = useRef<HTMLDivElement>(null);

  // Local state as fallback when query params are disabled
  const [localPage, setLocalPage] = useState(1);

  const page = resolveActivePage(
    syncWithQueryParam,
    searchParams?.get(queryParamName),
    localPage,
  );

  const handlePageChange = useCallback(
    (newPage: number) => {
      if (syncWithQueryParam && searchParams) {
        const params = new URLSearchParams(searchParams.toString());
        if (newPage <= 1) {
          params.delete(queryParamName);
        } else {
          params.set(queryParamName, newPage.toString());
        }
        const queryString = params.toString();
        router.push(queryString ? `${pathname}?${queryString}` : pathname, {
          scroll: false,
        });
      } else {
        setLocalPage(newPage);
      }

      // Smoothly scroll to the top of the container to prevent abrupt jumping
      scrollContainerIntoViewIfAboveFold(containerRef.current);
    },
    [syncWithQueryParam, searchParams, queryParamName, pathname, router],
  );

  const queryOptions = buildPostGridQueryOptions({
    publicTag,
    hiddenTags,
    contributorId,
    page,
    locale,
    skipSlug,
    pageSize,
  });

  const queryInitialData = buildPaginatedPostsInitialData({
    page,
    initialData,
    posts: initialPosts,
  });

  const { data, isError, isPending, isFetched, isFetching, refetch } = useQuery(
    {
      ...queryOptions,
      placeholderData: keepPreviousData,
      initialData: queryInitialData,
    },
  );

  const posts = data?.posts ?? [];
  const hasMore = data?.hasMore ?? false;
  const totalPages = data?.totalPages ?? 1;
  const hidePagination = shouldHidePagination({ hasMore, totalPages, page });
  const isInitialLoading = !isFetched && isPending;

  return (
    <div ref={containerRef} className={cn("space-y-stack", className)}>
      <div
        className={cn(
          "min-h-[320px] transition-opacity duration-200 motion-reduce:transition-none",
          isFetching && "opacity-60",
        )}
      >
        {isInitialLoading ? (
          <AppPostGridSkeleton
            count={pageSize}
            hidePostTitles={hidePostTitles}
            showHeader={false}
          />
        ) : isError ? (
          <PostQueryFeedback onRetry={() => void refetch()} />
        ) : posts.length === 0 ? (
          <PostQueryFeedback showBrowseAll />
        ) : (
          <AppPostGrid
            hidePostTitles={hidePostTitles}
            posts={posts}
            prioritizeLeadImage={prioritizeLeadImage}
          />
        )}
      </div>

      {data && !hidePagination && (
        <PaginationPanel
          className="mt-4 md:mt-8"
          totalPages={data.totalPages}
          page={data.page}
          onPageChange={handlePageChange}
        />
      )}
    </div>
  );
}

/**
 * Stands in for the grid in prerendered HTML, where the query string is unknown
 * and `useSearchParams` defers the real grid to the browser. Shows the posts
 * the server already loaded, or a skeleton when there are none.
 */
function AppPostGridPaginatedFallback({
  initialData,
  hidePostTitles,
  prioritizeLeadImage,
  pageSize = DEFAULT_PAGE_SIZE,
  className,
}: AppPostGridPaginatedProps) {
  if (!initialData?.posts.length) {
    return (
      <AppPostGridSkeleton
        count={pageSize}
        hidePostTitles={hidePostTitles}
        showHeader={false}
      />
    );
  }

  const { posts, page, totalPages } = initialData;
  return (
    <div className={cn("space-y-stack", className)}>
      <div className="min-h-[320px]">
        <AppPostGrid
          hidePostTitles={hidePostTitles}
          posts={posts}
          prioritizeLeadImage={prioritizeLeadImage}
        />
      </div>
      {!shouldHidePagination(initialData) && (
        // The buttons need the real grid's handler, so they must not look
        // usable yet. They stay in place to keep the layout from moving.
        <div inert className="opacity-60">
          <PaginationPanel
            className="mt-4 md:mt-8"
            totalPages={totalPages}
            page={page}
          />
        </div>
      )}
    </div>
  );
}

export default function AppPostGridPaginated(props: AppPostGridPaginatedProps) {
  return (
    <Suspense fallback={<AppPostGridPaginatedFallback {...props} />}>
      <AppPostGridPaginatedContent {...props} />
    </Suspense>
  );
}
