import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import type { HiddenTag } from "@/payload-types";
import { cn } from "@/utils/common";
import { makePublicTagPath } from "@/utils/post";

export function PublicTagList({
  className,
  tags,
  ...props
}: ComponentProps<"div"> & { tags: HiddenTag[] }) {
  const t = useTranslations("posts");
  return (
    <div
      className={cn("mt-6 flex flex-wrap items-center gap-2", className)}
      {...props}
    >
      <span className="text-sm font-medium text-foreground-muted">
        {t("tags")}
      </span>
      {tags.map((tag) => (
        <Link
          key={tag.id}
          href={makePublicTagPath(tag.tag)}
          className="inline-flex max-w-full items-center rounded-pill border border-brand-orange bg-brand-orange px-3 py-1.5 text-sm font-medium break-words text-white transition-colors duration-150 hover:border-brand-orange-hover hover:bg-brand-orange-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none active:border-brand-orange-active active:bg-brand-orange-active motion-reduce:transition-none"
        >
          {tag.label}
        </Link>
      ))}
    </div>
  );
}
