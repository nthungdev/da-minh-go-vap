"use client";

import { CarouselPlaybackButton } from "@/components/app-carousel";
import { useCarousel } from "@/hooks/use-carousel";
import { cn } from "@/utils/common";

interface TheBibleVerseProps extends React.HTMLAttributes<HTMLDivElement> {
  verses: {
    verse: string;
    reference?: string | null;
  }[];
}

export default function TheBibleVerse({
  verses,
  className,
}: TheBibleVerseProps) {
  const { currentIndex, containerProps, isUserPaused, toggleUserPause } =
    useCarousel({
      count: verses.length,
      durations: 5000,
    });

  const currentVerse = verses[currentIndex];
  if (!currentVerse) return null;

  return (
    <div className="space-y-2 pt-2 pb-4" {...containerProps}>
      <blockquote className={cn("mx-auto w-fit max-w-5xl", className)}>
        {/* Loose leading keeps stacked Vietnamese diacritics apart when the heading wraps */}
        <p className="px-3 text-center text-2xl leading-snug font-semibold tracking-wider text-balance break-words text-brand-teal uppercase lg:text-4xl lg:leading-snug xl:text-3xl">
          {currentVerse.verse}
        </p>
        <div
          aria-hidden="true"
          className="mt-3 h-2.25 bg-terracotta bg-[url(/svgs/divider-ornament.svg)] bg-size-[3rem_100%] bg-repeat-round"
        />
        {currentVerse.reference && (
          <cite className="mt-2 block px-3 text-right font-system-serif text-lg break-words text-foreground italic lg:text-2xl">
            {currentVerse.reference}
          </cite>
        )}
      </blockquote>
      {verses.length > 1 && (
        <div className="flex justify-center">
          <CarouselPlaybackButton
            isUserPaused={isUserPaused}
            onToggle={toggleUserPause}
          />
        </div>
      )}
    </div>
  );
}
