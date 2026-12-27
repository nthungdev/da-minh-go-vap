import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { HTMLAttributes } from "react";
import type { AppPost } from "@/definitions";
import { transformUrl } from "@/utils/cloudflare";
import { cn } from "@/utils/common";
import { getImageLoadingProps } from "@/utils/lead-image";

interface AppPostGridProps extends HTMLAttributes<HTMLElement> {
  posts: AppPost[];
  hidePostTitles?: boolean;
  /** Set when this grid opens the page: its first image then loads at once. */
  prioritizeLeadImage?: boolean;
}

export default function AppPostGrid({
  posts,
  hidePostTitles,
  className,
  prioritizeLeadImage = false,
}: AppPostGridProps) {
  const t = useTranslations("common");
  return (
    <ul
      className={cn(
        "app-post-grid relative grid grid-flow-row gap-stack md:grid-cols-2 md:gap-gutter lg:grid-cols-4",
        className,
      )}
    >
      {posts.map((post, index) => (
        <li className="min-w-0" key={post.slug}>
          <Link
            prefetch={false}
            href={`/posts/${post.slug}`}
            className="group block size-full overflow-hidden rounded-2xl border border-border bg-surface shadow-sm transition-[box-shadow,border-color] duration-200 hover:border-primary/40 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none active:shadow-xs motion-reduce:transition-none"
          >
            <div className="relative aspect-video overflow-hidden bg-surface-muted">
              {typeof post.thumbnail !== "string" &&
                typeof post.thumbnail.url === "string" && (
                  <Image
                    unoptimized
                    className="object-cover"
                    src={transformUrl(post.thumbnail.url, {
                      width: "400",
                      quality: "80",
                    })}
                    {...getImageLoadingProps(
                      prioritizeLeadImage && index === 0,
                    )}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    alt={t("thumbnailAlt", { title: post.title })}
                  />
                )}
            </div>
            {!hidePostTitles && (
              <div className="p-card-sm text-left text-base leading-snug font-semibold text-foreground transition-colors duration-200 group-hover:text-primary motion-reduce:transition-none">
                <span className="line-clamp-3 break-words">{post.title}</span>
              </div>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
