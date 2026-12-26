import {
  BookOpen,
  Church,
  CircleDot,
  Feather,
  Globe,
  HandHeart,
  HeartHandshake,
  Languages,
  type LucideIcon,
  Mic,
  Users,
  Video,
} from "lucide-react";
import { useLocale } from "next-intl";
import type { ComponentProps } from "react";
import Markdown, { type Components, type ExtraProps } from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import AppLazyVideo from "@/components/app-lazy-video";
import KeywordTooltip from "@/components/keyword-tooltip";
import { toCdnMediaUrl, transformUrl } from "@/utils/cloudflare";
import { cn } from "@/utils/common";
import { rehypePrioritizeLeadImage } from "@/utils/lead-image";
import {
  BANNER_IMAGE_TAG,
  rehypeMarkBannerImages,
} from "@/utils/markdown-banner-images";
import { preserveMarkdownWhitespace } from "@/utils/markdown-whitespace";
import { BANNER_VIDEO_SIZE, VIDEO_POSTER_TRANSFORM } from "@/utils/video-size";

export { preserveMarkdownWhitespace };

const FA_ICON_MAP: Record<string, LucideIcon> = {
  "fa-earth-asia": Globe,
  "fa-book-open": BookOpen,
  "fa-church": Church,
  "fa-hand-holding-heart": HeartHandshake,
  "fa-hands-praying": HandHeart,
  "fa-people-group": Users,
  "fa-feather-pointed": Feather,
  "fa-language": Languages,
  "fa-microphone": Mic,
  "fa-video": Video,
};

/** CDN widths offered for banner images. Uploaded banners are 1920px wide. */
const BANNER_IMAGE_WIDTHS = [800, 1280, 1920] as const;

/** Page content is at most 84rem wide: `max-w-8xl` minus its `lg:px-8` padding. */
const BANNER_IMAGE_SIZES = "(min-width: 88rem) 84rem, 100vw";

function isPayloadMediaUrl(src: unknown): src is string {
  return typeof src === "string" && src.includes("/api/media/file/");
}

function getBannerSrcSet(src: string): string {
  return BANNER_IMAGE_WIDTHS.map((width) => {
    const url = transformUrl(src, { width: String(width), quality: "80" });
    // Whitespace separates srcset candidates, so file names must not contain any.
    return `${url.replace(/\s/g, "%20")} ${width}w`;
  }).join(", ");
}

/**
 * Banner image that fills the content width. It sets no width/height: the real
 * ratio is unknown, and the 800x450 default would reserve too much height.
 */
function MarkdownBannerImage({
  node: _node,
  src,
  alt,
  className,
  ...imgProps
}: ComponentProps<"img"> & ExtraProps) {
  const responsiveProps = isPayloadMediaUrl(src)
    ? {
        src: transformUrl(src, { width: "800", quality: "80" }),
        srcSet: getBannerSrcSet(src),
        sizes: BANNER_IMAGE_SIZES,
      }
    : { src };

  return (
    // biome-ignore lint/performance/noImgElement: markdown renders arbitrary external image URLs
    <img
      loading="lazy"
      decoding="async"
      {...imgProps}
      {...responsiveProps}
      alt={alt ?? ""}
      className={cn("h-auto w-full max-w-full", className)}
    />
  );
}

/**
 * Video from raw HTML in a text block. When the author gives no size, it
 * reserves the space of a page banner video until the real size is known.
 */
function MarkdownVideo({
  node: _node,
  src,
  poster,
  ...videoProps
}: ComponentProps<"video"> & ExtraProps) {
  const { width, height, style } = videoProps;
  const hasAuthoredSize = Boolean(width || height || style);

  return (
    <AppLazyVideo
      {...videoProps}
      src={typeof src === "string" ? toCdnMediaUrl(src) : src}
      poster={
        isPayloadMediaUrl(poster)
          ? transformUrl(poster, VIDEO_POSTER_TRANSFORM)
          : poster
      }
      placeholderSize={hasAuthoredSize ? undefined : BANNER_VIDEO_SIZE}
    />
  );
}

function pickStringProp(
  props: Record<string, unknown>,
  ...keys: string[]
): string {
  for (const key of keys) {
    const val = props[key];
    if (typeof val === "string") return val;
  }
  return "";
}

function createMarkdownComponents(footnoteHeading: string): Components {
  return {
    // `node` is the hast element; omit it so it is not serialized into the page payload.
    img({
      node: _node,
      src,
      alt,
      width,
      height,
      loading,
      decoding,
      ...imgProps
    }) {
      const resolvedSrc = isPayloadMediaUrl(src)
        ? transformUrl(src, { width: "800", quality: "80" })
        : src;

      return (
        // biome-ignore lint/performance/noImgElement: markdown renders arbitrary external image URLs
        <img
          {...imgProps}
          className={cn("h-auto max-w-full", imgProps.className)}
          src={resolvedSrc}
          alt={alt ?? ""}
          width={width ?? 800}
          height={height ?? 450}
          loading={loading ?? "lazy"}
          decoding={decoding ?? "async"}
        />
      );
    },
    video: MarkdownVideo,
    source({ node: _node, src, ...sourceProps }) {
      return <source {...sourceProps} src={src ? toCdnMediaUrl(src) : src} />;
    },
    a({ node: _node, className, children, ...linkProps }) {
      return (
        <a
          {...linkProps}
          className={cn(
            "rounded-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none motion-reduce:transition-none",
            className,
          )}
        >
          {children}
        </a>
      );
    },
    table({ node: _node, className, children, ...tableProps }) {
      return (
        <div className="my-4 w-full overflow-x-auto">
          <table {...tableProps} className={cn("w-full", className)}>
            {children}
          </table>
        </div>
      );
    },
    pre({ node: _node, className, children, ...preProps }) {
      return (
        <pre
          {...preProps}
          className={cn("max-w-full overflow-x-auto", className)}
        >
          {children}
        </pre>
      );
    },
    link({ href, ...linkProps }) {
      if (typeof href === "string" && href.includes("font-awesome")) {
        return null;
      }
      return <link href={href} {...linkProps} />;
    },
    i({ node: _node, className, children, ...iconProps }) {
      if (typeof className === "string" && className.includes("fa-")) {
        const tokens = className.split(/\s+/);
        const matchedKey = tokens.find((token) => token in FA_ICON_MAP);
        const IconComponent = matchedKey ? FA_ICON_MAP[matchedKey] : CircleDot;
        if (IconComponent) {
          return (
            <i
              {...iconProps}
              className={cn(
                "inline-flex items-center justify-center",
                className,
              )}
              aria-hidden="true"
            >
              <IconComponent
                aria-hidden="true"
                className="inline-block size-[1em]"
              />
            </i>
          );
        }
      }
      return (
        <i className={className} {...iconProps}>
          {children}
        </i>
      );
    },
    // @ts-expect-error custom tags: banner images and keyword tooltip cards in markdown
    [BANNER_IMAGE_TAG]: MarkdownBannerImage,
    keyword: (props: {
      node?: unknown;
      children?: React.ReactNode;
      [key: string]: unknown;
    }) => {
      const title = pickStringProp(props, "data-title", "title");
      const description = pickStringProp(
        props,
        "data-description",
        "description",
      );
      const imageUrl = pickStringProp(
        props,
        "data-image",
        "image",
        "data-image-url",
      );
      const href = pickStringProp(props, "data-href", "href");

      return (
        <KeywordTooltip
          title={title}
          description={description}
          imageUrl={imageUrl}
          href={href}
        >
          {props.children}
        </KeywordTooltip>
      );
    },
    h2({ node: _node, id, className, children, ...h2Props }) {
      if (id === "footnote-label" || id === "user-content-footnote-label") {
        const visibleClass =
          typeof className === "string"
            ? className.replace(/\bsr-only\b/g, "").trim()
            : undefined;
        return (
          <h2
            id={id}
            className={cn(
              "mb-3 text-base tracking-tight text-gray-900",
              visibleClass,
            )}
            {...h2Props}
          >
            {footnoteHeading}
          </h2>
        );
      }
      return (
        <h2 id={id} className={className} {...h2Props}>
          {children}
        </h2>
      );
    },
  };
}

interface AppMarkdownProps {
  className?: string;
  children: string | null | undefined;
  locale?: string;
  /** Stretch images inside `.md-image` wrappers to the full content width. */
  fullWidthBanners?: boolean;
  /** Set when this text opens the page: its lead image then loads at once. */
  prioritizeLeadImage?: boolean;
}

function AppMarkdownContent({
  children,
  className,
  resolvedLocale,
  fullWidthBanners = false,
  prioritizeLeadImage = false,
  ...props
}: Omit<AppMarkdownProps, "locale"> & { resolvedLocale: string }) {
  const footnoteHeading = resolvedLocale === "en" ? "Footnotes" : "Chú thích";
  const components = createMarkdownComponents(footnoteHeading);
  const rehypePlugins = [
    rehypeRaw,
    ...(prioritizeLeadImage ? [rehypePrioritizeLeadImage] : []),
    ...(fullWidthBanners ? [rehypeMarkBannerImages] : []),
  ];
  const content =
    typeof children === "string"
      ? preserveMarkdownWhitespace(children)
      : children;

  return (
    <div className={cn("markdown", className)}>
      <Markdown
        {...props}
        remarkPlugins={[remarkGfm]}
        rehypePlugins={rehypePlugins}
        components={components}
      >
        {content}
      </Markdown>
    </div>
  );
}

function AppMarkdownWithLocale(props: Omit<AppMarkdownProps, "locale">) {
  const activeLocale = useLocale();
  return <AppMarkdownContent {...props} resolvedLocale={activeLocale} />;
}

export default function AppMarkdown({ locale, ...props }: AppMarkdownProps) {
  if (locale) {
    return <AppMarkdownContent {...props} resolvedLocale={locale} />;
  }
  return <AppMarkdownWithLocale {...props} />;
}
