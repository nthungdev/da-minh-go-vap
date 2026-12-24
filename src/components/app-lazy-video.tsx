"use client";

import { type ComponentProps, useEffect, useRef, useState } from "react";
import type { VideoSize } from "@/utils/video-size";

/** How far outside the viewport a video starts to load. */
const LOAD_MARGIN = "300px 0px";

interface AppLazyVideoProps extends ComponentProps<"video"> {
  /** Size to reserve until the video reports its own. */
  placeholderSize?: VideoSize;
}

/**
 * Video that downloads nothing until it is near the viewport. `autoPlay` starts
 * playback at that point. Readers who prefer reduced motion get controls instead.
 */
export default function AppLazyVideo({
  autoPlay,
  controls,
  placeholderSize,
  poster,
  ...props
}: AppLazyVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [naturalSize, setNaturalSize] = useState<VideoSize>();
  const [isAutoPlayBlocked, setIsAutoPlayBlocked] = useState(false);
  const size = placeholderSize && (naturalSize ?? placeholderSize);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let isNear = false;

    const syncPlayback = () => {
      setIsAutoPlayBlocked(Boolean(autoPlay) && reducedMotion.matches);
      if (!isNear) return;
      if (autoPlay && !reducedMotion.matches) {
        void video.play().catch(() => {});
        return;
      }
      if (autoPlay) {
        video.pause();
        if (poster) return;
      }
      // Fetches the length for the controls and the first frame to show.
      video.preload = "metadata";
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        isNear = true;
        observer.disconnect();
        syncPlayback();
      },
      { rootMargin: LOAD_MARGIN },
    );

    syncPlayback();
    observer.observe(video);
    reducedMotion.addEventListener("change", syncPlayback);
    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener("change", syncPlayback);
    };
  }, [autoPlay, poster]);

  return (
    // `autoPlay` is left out of the markup because it would override `preload`.
    <video
      {...props}
      {...size}
      ref={videoRef}
      controls={controls || isAutoPlayBlocked}
      poster={poster}
      preload="none"
      onLoadedMetadata={(event) => {
        const { videoWidth, videoHeight } = event.currentTarget;
        if (videoWidth && videoHeight) {
          setNaturalSize({ width: videoWidth, height: videoHeight });
        }
      }}
    />
  );
}
