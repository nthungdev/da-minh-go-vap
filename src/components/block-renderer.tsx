import { getLocale } from "next-intl/server";
import { fetchAllPosts, fetchPostsByHiddenTags } from "@/actions/post";
import { AppAccordionDefault } from "@/components/app-accordion";
import AppCardTabs from "@/components/app-card-tabs";
import AppMarkdown from "@/components/app-markdown";
import AppQuote from "@/components/app-quote";
import AppSpace from "@/components/app-space";
import AppTimelineCards from "@/components/app-timeline-cards";
import AppVideo from "@/components/app-video";
import ImageLinkList from "@/components/image-link-list";
import ImageSlideshow from "@/components/image-slideshow";
import PostGroup from "@/components/post-group";
import PostGroupTabs from "@/components/post-group-tabs";
import SpotifyPodcastList from "@/components/spotify-podcast-list";
import TheBibleVerse from "@/components/the-bible-verse";
import TheLatestPosts from "@/components/the-latest-posts";
import VideoGrid from "@/components/video-grid";
import type { AppPost, BlockType } from "@/definitions";
import type { Locale } from "@/i18n/config";
import {
  type PaginatedPostsData,
  resolvePostGroupLimit,
} from "@/utils/post-pagination";

function NotImplementedBlock() {
  return <div>Not Implemented</div>;
}

type BlockTypeMap = {
  [K in BlockType as K["blockType"]]: React.ComponentType<never>;
};

const componentsMap = {
  accordionContentBlock: AppAccordionDefault,
  bibleVerseBlock: TheBibleVerse,
  imageSlideshowBlock: ImageSlideshow,
  latestPostGridBlock: TheLatestPosts,
  linksBlock: ImageLinkList,
  postGroupBlock: PostGroup,
  spaceBlock: AppSpace,
  tabbedContentBlock: AppCardTabs,
  tabbedPostGroupBlock: PostGroupTabs,
  textBlock: AppMarkdown,
  timelineBlock: AppTimelineCards,
  quoteBlock: AppQuote,
  // TODO
  dynamicImageBlock: NotImplementedBlock,
  imageBlock: NotImplementedBlock,
  mapBlock: NotImplementedBlock,
  videoBlock: AppVideo,
  videoGridBlock: VideoGrid,
  spotifyPodcastList: SpotifyPodcastList,
} satisfies BlockTypeMap;

interface BlockContext {
  /** Whether this block opens the page, so its lead image loads at once. */
  isLeadBlock: boolean;
}

type BlockToPropsMap = {
  [K in BlockType["blockType"]]: (
    block: Extract<BlockType, { blockType: K }>,
    context: BlockContext,
  ) =>
    | React.ComponentProps<(typeof componentsMap)[K]>
    | Promise<React.ComponentProps<(typeof componentsMap)[K]>>;
};

const mapBlockToProps: BlockToPropsMap = {
  accordionContentBlock: (block) => ({
    id: block.id || "accordion",
    items: block.items.map((item) => ({
      title: item.title,
      body: item.content ? (
        <AppMarkdown>{item.content}</AppMarkdown>
      ) : undefined,
      items: item.children?.map((subItem) => ({
        title: subItem.title,
        body: subItem.content ? (
          <AppMarkdown>{subItem.content}</AppMarkdown>
        ) : undefined,
        items: subItem.children?.map((subSubItem) => ({
          title: subSubItem.title,
          body: subSubItem.content ? (
            <AppMarkdown>{subSubItem.content}</AppMarkdown>
          ) : undefined,
        })),
      })),
    })),
  }),
  bibleVerseBlock: (block) => ({
    verses: [
      {
        verse: block.verse as string,
        reference: block.reference as string,
      },
    ],
  }),
  dynamicImageBlock: () => ({}),
  imageBlock: () => ({}),
  imageSlideshowBlock: (block) => ({
    id: block.id || "slideshow",
    slides: block.images?.filter((image) => typeof image !== "string") || [],
  }),
  latestPostGridBlock: async (block) => {
    const postCount =
      block.postCount === "4" ? 4 : block.postCount === "5" ? 5 : undefined;
    let initialPosts: AppPost[] | undefined;
    let initialPostsUpdatedAt: number | undefined;
    try {
      const locale = (await getLocale()) as Locale;
      initialPosts = await fetchAllPosts({ limit: postCount ?? 4, locale });
      initialPostsUpdatedAt = Date.now();
    } catch (error) {
      console.error("Failed to preload latest posts on server:", error);
    }
    return {
      postCount,
      initialPosts,
      initialPostsUpdatedAt,
    };
  },
  linksBlock: (block) => ({
    title: block.title,
    links: block.links,
  }),
  mapBlock: () => ({}),
  postGroupBlock: async (block, { isLeadBlock }) => {
    const hiddenTags = block.hiddenTags
      .filter((tag) => typeof tag !== "string")
      .map((tag) => tag.tag);
    const enablePagination = Boolean(block.enablePagination);
    const limit = resolvePostGroupLimit({
      limit: block.limit,
      enablePagination,
      displayType: block.displayType,
    });
    let initialData: PaginatedPostsData | undefined;
    if (hiddenTags.length > 0) {
      try {
        const locale = (await getLocale()) as Locale;
        initialData = await fetchPostsByHiddenTags(hiddenTags, {
          limit,
          locale,
        });
      } catch (error) {
        console.error("Failed to preload post group on server:", error);
      }
    }
    return {
      title: block.title,
      limit,
      hasMore: block.viewMoreButton.enableViewMoreButton,
      enablePagination,
      hidePostTitles: block.hidePostTitles,
      hiddenTags,
      type: block.displayType,
      initialData,
      prioritizeLeadImage: isLeadBlock,
    };
  },
  quoteBlock: (block) => ({
    quote: block.content,
  }),
  spaceBlock: (block) => ({
    size: block.size,
  }),
  tabbedContentBlock: (block) => ({
    tabs: block.tabs.map((t) => ({
      title: t.title,
      body: <AppMarkdown>{t.content}</AppMarkdown>,
    })),
  }),
  tabbedPostGroupBlock: async (block) => {
    const locale = (await getLocale()) as Locale;
    const groups =
      block.tabs?.map((tab) => {
        const rel = tab.viewMoreButton.relativeUrl;
        return {
          title: tab.title,
          hiddenTags: tab.hiddenTags
            .filter((t) => typeof t !== "string")
            .map((t) => t.tag),
          limit: tab.limit,
          viewMoreButton: {
            enable: tab.viewMoreButton.enableViewMoreButton,
            relativeUrl:
              typeof rel === "object" && rel !== null ? rel.path : rel,
          },
        };
      }) ?? [];

    const allUniqueHiddenTags = Array.from(
      new Set(groups.flatMap((group) => group.hiddenTags)),
    );

    let initialPosts: AppPost[] | undefined;
    if (allUniqueHiddenTags.length > 0) {
      const query = await fetchPostsByHiddenTags(allUniqueHiddenTags, {
        limit: 6,
        locale,
      });
      initialPosts = query.posts;
    }

    const blockRel = block.viewMoreButton.relativeUrl;

    return {
      title: block.title || undefined,
      viewMoreButton: {
        enable: block.viewMoreButton.enableViewMoreButton,
        relativeUrl:
          typeof blockRel === "object" && blockRel !== null
            ? blockRel.path
            : blockRel,
      },
      groups,
      initialPosts,
    };
  },
  textBlock: (block, { isLeadBlock }) => ({
    children: block.content,
    fullWidthBanners: true,
    prioritizeLeadImage: isLeadBlock,
  }),
  timelineBlock: (block) => ({
    title: block.title,
    cards: block.items.map((item) => ({
      title: item.title,
      description: item.description || undefined,
      thumbnail: item.thumbnail,
      url: typeof item.link !== "string" ? item.link?.path : undefined,
    })),
  }),
  videoBlock: (block) => ({
    video: block.video,
    poster: block.poster,
  }),
  videoGridBlock: (block) => ({
    title: block.title || undefined,
    videos: block.videos,
    pageSize: block.pageSize || undefined,
  }),
  spotifyPodcastList: (block) => ({
    episodes: block.episodes || [],
    pageSize: block.pageSize || undefined,
  }),
};

const BlockRenderer = async ({
  block,
  isLeadBlock = false,
}: {
  block: BlockType;
  isLeadBlock?: boolean;
}) => {
  const Component = componentsMap[block.blockType];
  if (!Component) return null;
  const propsMapper = mapBlockToProps[block.blockType];
  const props = await propsMapper(block as never, { isLeadBlock });
  // @ts-expect-error
  return <Component {...props} />;
};

export default BlockRenderer;
