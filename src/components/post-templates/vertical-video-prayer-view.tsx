import { useTranslations } from "next-intl";
import AppMarkdown from "@/components/app-markdown";
import type { VerticalVideoPrayerBlock } from "@/payload-types";
import { stripWrappingQuotes } from "@/utils/quote";

interface Props {
  block: VerticalVideoPrayerBlock;
}

export default function VerticalVideoPrayerView({ block }: Props) {
  const t = useTranslations("postTemplates");
  const { video, intentionPrayer, scriptureAnchor } = block;

  const videoId = encodeURIComponent(video.videoId.trim());
  const facebookWatchUrl = `https://www.facebook.com/watch/?v=${videoId}`;
  const embedUrl =
    video.type === "youtube"
      ? `https://www.youtube.com/embed/${videoId}`
      : `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(facebookWatchUrl)}&show_text=0`;
  const verse = scriptureAnchor?.verse
    ? stripWrappingQuotes(scriptureAnchor.verse)
    : null;

  return (
    <article className="md:grid md:grid-cols-[minmax(200px,1fr)_4fr] md:gap-10">
      <div className="mb-5 flex justify-center md:mb-0">
        <div className="aspect-[9/16] w-full max-w-[420px] overflow-hidden rounded-xl bg-ink shadow-sm">
          <iframe
            src={embedUrl}
            title={t("videoPrayerTitle")}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            className="block size-full border-0"
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-col justify-start text-justify text-base leading-[1.75] text-foreground md:justify-center md:text-lg lg:text-xl">
        <div>
          <AppMarkdown className="prose prose-p:my-0 prose-p:text-justify max-w-none text-[1em] leading-[1.75] text-foreground [&_h1]:text-brand-orange [&_h2:not(#footnote-label,#user-content-footnote-label)]:text-brand-teal [&>p:last-child]:inline">
            {intentionPrayer}
          </AppMarkdown>
          {verse && (
            <>
              {" "}
              <strong className="rounded-xs bg-highlight-bg box-decoration-clone px-1.5 py-0.5 font-semibold text-highlight-text">
                “{verse}”
              </strong>
              {scriptureAnchor?.reference && (
                <> ({scriptureAnchor.reference})</>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}
