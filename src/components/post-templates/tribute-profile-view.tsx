import Image from "next/image";
import { useTranslations } from "next-intl";
import AppMarkdown from "@/components/app-markdown";
import type { Media, TributeProfileBlock } from "@/payload-types";
import { transformUrl } from "@/utils/cloudflare";
import {
  normalizeFactLabel,
  resolveBiographyHeading,
  resolveTributeSources,
} from "@/utils/tribute-profile";

export default function TributeProfileView({
  block,
}: {
  block: TributeProfileBlock;
}) {
  const t = useTranslations("postTemplates");
  const {
    fullName,
    subtitle,
    portrait,
    summaryFacts,
    biographyHeading,
    biography,
    sources,
  } = block;
  const portraitMedia: Media | null =
    typeof portrait === "object" ? portrait : null;
  const facts = (summaryFacts ?? []).flatMap((fact, index) => {
    const label = fact.label ? normalizeFactLabel(fact.label) : "";
    const value = fact.value?.trim() ?? "";
    if (!(label && value)) return [];
    return [{ id: fact.id ?? String(index), label, value }];
  });
  const resolvedSources = resolveTributeSources(sources);

  return (
    <article className="bg-surface">
      <header className="flex flex-col gap-6 md:flex-row md:items-start md:gap-8">
        {portraitMedia?.url && (
          <Image
            src={transformUrl(portraitMedia.url, {
              width: "480",
              height: "640",
              fit: "cover",
            })}
            width={240}
            height={320}
            alt={portraitMedia.alt || fullName}
            className="mx-auto aspect-[3/4] w-48 shrink-0 rounded-xl bg-surface-muted object-cover shadow-sm sm:w-56 md:mx-0 md:w-60"
          />
        )}
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <h2 className="text-2xl leading-tight font-semibold text-brand-teal md:text-3xl">
            {fullName}
          </h2>
          {subtitle?.trim() && (
            <p className="mt-1.5 text-base text-foreground-muted italic md:text-lg">
              {subtitle}
            </p>
          )}
          {facts.length > 0 && (
            <dl className="mt-4 space-y-2 rounded-r-lg border-l-4 border-primary bg-surface-muted px-5 py-4 text-sm leading-relaxed md:text-base">
              {facts.map((fact) => (
                <div key={fact.id}>
                  <dt className="inline font-semibold text-foreground">
                    {fact.label}:{" "}
                  </dt>
                  <dd className="inline text-foreground-muted">{fact.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </header>

      <section className="mt-8">
        <h3 className="mb-3 text-lg font-bold text-foreground md:text-xl lg:text-2xl">
          {resolveBiographyHeading(biographyHeading, t("tributeBiography"))}
        </h3>
        <AppMarkdown className="space-y-4 text-base leading-[1.8] text-foreground md:text-justify md:text-lg lg:text-xl [&_h1]:text-xl [&_h1]:text-brand-orange md:[&_h1]:text-2xl [&_h2:not(#footnote-label,#user-content-footnote-label)]:text-lg [&_h2:not(#footnote-label,#user-content-footnote-label)]:text-brand-teal md:[&_h2:not(#footnote-label,#user-content-footnote-label)]:text-xl lg:[&_h2:not(#footnote-label,#user-content-footnote-label)]:text-2xl [&_h3]:text-base md:[&_h3]:text-lg lg:[&_h3]:text-xl">
          {biography}
        </AppMarkdown>
      </section>

      {resolvedSources.length > 0 && (
        <section className="mt-8 border-t border-border pt-5">
          <h3 className="mb-2.5 text-base font-semibold text-foreground">
            {t("source")}
          </h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground-muted md:text-base">
            {resolvedSources.map((source) => (
              <li key={source.id} className="[overflow-wrap:anywhere]">
                {source.href ? (
                  <a
                    href={source.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-sm text-primary underline decoration-primary/50 underline-offset-2 transition-colors duration-150 hover:text-primary-900 hover:decoration-primary-900 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none active:text-primary-950 motion-reduce:transition-none"
                  >
                    {source.label}
                  </a>
                ) : (
                  <span>{source.label}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
