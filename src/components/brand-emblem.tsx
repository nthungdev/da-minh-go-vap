import Image from "next/image";
import type { Media } from "@/payload-types";
import { getUploadedLogoUrl } from "@/utils/brand-logo";
import { transformUrl } from "@/utils/cloudflare";
import { cn } from "@/utils/common";

interface BrandEmblemProps {
  logo?: Media | null;
  /** Rendered size in CSS pixels, used for the image `sizes` hint. */
  size: number;
  className?: string;
}

/**
 * The congregation's emblem. Shows the logo from Site Settings, or the shield
 * shipped with the site when that logo is missing or blank. Decorative: the
 * congregation's name is always written next to it.
 */
export default function BrandEmblem({
  logo,
  size,
  className,
}: BrandEmblemProps) {
  const uploadedUrl = getUploadedLogoUrl(logo);

  return (
    <Image
      unoptimized
      src={uploadedUrl ? transformUrl(uploadedUrl) : "/images/emblem.webp"}
      alt=""
      width={size}
      height={size}
      className={cn("shrink-0 object-contain", className)}
    />
  );
}
