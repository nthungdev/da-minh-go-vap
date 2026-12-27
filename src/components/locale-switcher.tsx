"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { setLocale } from "@/actions/locale";
import Spinner from "@/components/spinner";
import { type Locale, localeLabels } from "@/i18n/config";
import { cn } from "@/utils/common";

export default function LocaleSwitcher() {
  const t = useTranslations("navigation");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const locale = useLocale();
  const nextLocale = (locale === "en" ? "vi" : "en") as Locale;
  const label = localeLabels[nextLocale];

  async function switchLocale() {
    startTransition(async () => {
      await setLocale(nextLocale);
      // The action's own response re-renders the locale route chosen before
      // the cookie changed; a refresh re-runs the cookie-based rewrite.
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      className="relative inline-flex min-h-11 shrink-0 items-center justify-center rounded-md px-2 py-1.5 text-sm font-medium whitespace-nowrap text-foreground transition-colors duration-150 hover:cursor-pointer hover:bg-accent hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-accent disabled:pointer-events-none motion-reduce:transition-none sm:px-3"
      onClick={switchLocale}
      disabled={isPending}
      aria-busy={isPending || undefined}
      aria-label={t("switchLocale", { language: label })}
      data-current-locale={locale}
    >
      <span lang={nextLocale} className={cn(isPending && "opacity-30")}>
        {label}
      </span>
      <div
        aria-hidden={!isPending}
        className={cn(
          "absolute inset-0 flex size-full items-center justify-center",
          !isPending && "hidden",
        )}
      >
        <Spinner
          className={cn("size-4 text-primary", isPending ? "block" : "hidden")}
        />
      </div>
    </button>
  );
}
