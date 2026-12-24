import type { Media } from "@/payload-types";

export interface VideoSize {
  width: number;
  height: number;
}

/** Size of the wide videos the site uses as page banners. */
export const BANNER_VIDEO_SIZE: VideoSize = { width: 1920, height: 576 };

/** Page content is at most 1344px wide, so a 1280px poster is sharp enough. */
export const VIDEO_POSTER_TRANSFORM = { width: "1280", quality: "80" };

/**
 * Size to reserve for a video before it loads. Payload stores no size for video
 * files, so the poster, which is a frame of the video, supplies the ratio.
 */
export function getReservedVideoSize(
  poster?: Pick<Media, "width" | "height"> | null,
): VideoSize {
  if (poster?.width && poster.height) {
    return { width: poster.width, height: poster.height };
  }
  return BANNER_VIDEO_SIZE;
}
