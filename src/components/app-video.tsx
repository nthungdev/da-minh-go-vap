import AppLazyVideo from "@/components/app-lazy-video";
import { getDataOrUndefined } from "@/payload/utils/data";
import type { VideoBlock } from "@/payload-types";
import { transformUrl } from "@/utils/cloudflare";
import {
  getReservedVideoSize,
  VIDEO_POSTER_TRANSFORM,
} from "@/utils/video-size";

type AppVideoProps = Pick<VideoBlock, "video" | "poster">;

/** Silent looping video that fills the content width. */
export default function AppVideo({ video, poster }: AppVideoProps) {
  const videoMedia = getDataOrUndefined(video);
  const posterMedia = getDataOrUndefined(poster);
  if (!videoMedia?.url) return null;

  return (
    <div className="my-5">
      <AppLazyVideo
        {...getReservedVideoSize(posterMedia)}
        className="block h-auto w-full rounded-xl shadow-[0_6px_18px_rgba(0,0,0,0.25)]"
        src={videoMedia.url}
        poster={
          posterMedia?.url
            ? transformUrl(posterMedia.url, VIDEO_POSTER_TRANSFORM)
            : undefined
        }
        aria-label={videoMedia.alt}
        autoPlay
        loop
        muted
        playsInline
      />
    </div>
  );
}
