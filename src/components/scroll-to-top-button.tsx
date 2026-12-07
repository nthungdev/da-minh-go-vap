"use client";

import { ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { SITE_FOOTER_ID } from "@/definitions/layout";

export default function ScrollToTopButton() {
  const t = useTranslations("common");
  const [isVisible, setIsVisible] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Show the button once the page is scrolled down. While the site footer is on screen,
  // lift the button by the visible footer height so it rests above the footer instead of
  // covering its text. The lift goes straight to the DOM to skip a render per scroll frame;
  // the button stays mounted (and `hidden`) so the ref is always available.
  useEffect(() => {
    let frame = 0;

    const update = () => {
      frame = 0;
      setIsVisible(window.scrollY > 300);

      const footer = document.getElementById(SITE_FOOTER_ID);
      const footerOnScreen = footer
        ? window.innerHeight - footer.getBoundingClientRect().top
        : 0;
      buttonRef.current?.style.setProperty(
        "translate",
        `0 ${-Math.max(0, footerOnScreen)}px`,
      );
    };

    const scheduleUpdate = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    // Content above the footer can change height without a scroll (images, client data).
    const resizeObserver = new ResizeObserver(scheduleUpdate);
    resizeObserver.observe(document.body);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      resizeObserver.disconnect();
    };
  }, []);

  const scrollToTop = () => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      hidden={!isVisible}
      aria-label={t("scrollToTop")}
      onClick={scrollToTop}
      className="fixed right-4 bottom-4 z-20 inline-flex size-11 items-center justify-center rounded-pill border border-border bg-surface-elevated/95 text-primary shadow-lg transition-colors duration-150 hover:cursor-pointer hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none active:bg-primary-900 active:text-primary-foreground motion-reduce:transition-none sm:right-6 sm:bottom-6"
    >
      <ArrowUp className="size-4" aria-hidden="true" />
    </button>
  );
}
