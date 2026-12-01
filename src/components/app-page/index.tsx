import Image from "next/image";
import { getLocale } from "next-intl/server";
import type { HTMLAttributes } from "react";
import AppBanners from "@/components/app-banners";
import AppPageContent from "@/components/app-page/app-page-content";
import type { Locale } from "@/i18n/config";
import { getDataOrUndefined } from "@/payload/utils/data";
import type { Media } from "@/payload-types";
import { transformUrl } from "@/utils/cloudflare";
import { getNavBarGlobal } from "@/utils/menu";

interface AppPageProps extends HTMLAttributes<HTMLDivElement> {
  banners?: Media[];
  showDecorativeGraphic?: boolean;
}

export default async function AppPage({
  children,
  className,
  banners,
  showDecorativeGraphic,
  ...props
}: AppPageProps) {
  const locale = (await getLocale()) as Locale;
  const navBar = await getNavBarGlobal(locale);

  const hasBanners = !!banners?.length;
  const imageMobileUrl = getDataOrUndefined(
    navBar.bottomDecorativeGraphic?.imageMobile,
  )?.url;
  const imageDesktopUrl = getDataOrUndefined(
    navBar.bottomDecorativeGraphic?.imageDesktop,
  )?.url;
  const shouldShowDecorativeGraphic =
    showDecorativeGraphic &&
    hasBanners &&
    !!(imageMobileUrl || imageDesktopUrl);

  return (
    <div className="w-full" {...props}>
      {!!banners?.length && <AppBanners banners={banners} />}

      {shouldShowDecorativeGraphic && (
        <div className="relative">
          {/* Extend 1px below the banner bottom edge so subpixel scaling does not expose a 1px seam from the underlying banner */}
          <picture className="pointer-events-none absolute right-0 -bottom-px left-0 z-10 block w-full select-none">
            {imageMobileUrl && (
              <source
                media="(max-width: 799px)"
                srcSet={transformUrl(imageMobileUrl)}
              />
            )}

            {imageDesktopUrl && (
              <source
                media="(min-width: 800px)"
                srcSet={transformUrl(imageDesktopUrl)}
              />
            )}

            {imageMobileUrl && (
              <Image
                unoptimized
                className="w-full"
                src={transformUrl(imageMobileUrl, { quality: "80" })}
                alt=""
                width={0}
                height={0}
                sizes="100vw"
                loading="lazy"
              />
            )}
          </picture>
        </div>
      )}

      <AppPageContent className={className}>{children}</AppPageContent>
    </div>
  );
}
