import { useTranslations } from "next-intl";
import AppMarkdown from "@/components/app-markdown";
import type { DominicanSpiritualityBlock } from "@/payload-types";
import { cn } from "@/utils/common";
import { stripWrappingQuotes } from "@/utils/quote";

interface Props {
  block: DominicanSpiritualityBlock;
  isTitleHidden?: boolean;
}

const MARKDOWN_CLASS_NAME = [
  "prose prose-p:mt-0 prose-p:mb-4 prose-p:text-justify prose-ul:my-0 prose-ul:mb-4 prose-ul:ml-6 prose-ul:list-none prose-li:my-0 prose-li:p-0 max-w-none text-[1em] leading-[1.8] text-ink-strong",
  "[&_h1]:text-brand-orange [&_h2:not(#footnote-label,#user-content-footnote-label)]:text-brand-teal",
  "[&_ul_ul]:mb-0",
  "[&_li>p]:mb-0 [&_li>p]:text-left",
  "[&_blockquote]:my-6 [&_blockquote]:rounded-lg [&_blockquote]:border-l-4 [&_blockquote]:border-callout-accent [&_blockquote]:bg-callout-bg-alt [&_blockquote]:pl-4 [&_blockquote]:text-ink-muted [&_blockquote]:italic",
].join(" ");

const HEADING_CLASS_NAME =
  "mt-8 mb-4 text-center leading-tight font-bold break-words uppercase";

export default function DominicanSpiritualityView({
  block,
  isTitleHidden,
}: Props) {
  const Heading = isTitleHidden ? "h1" : "h2";
  const SectionHeading = isTitleHidden ? "h2" : "h3";
  const t = useTranslations("postTemplates");
  const {
    reflectionTitle,
    theme,
    lead,
    points,
    closingPrayer,
    author,
    authorAffiliation,
  } = block;

  return (
    <article className="w-full rounded-3xl border border-border bg-surface p-card-sm text-base leading-[1.8] [overflow-wrap:anywhere] text-ink-strong shadow-md sm:p-8 sm:text-lg lg:text-xl">
      <header>
        <Heading
          className={cn(
            HEADING_CLASS_NAME,
            "text-brand-orange",
            isTitleHidden
              ? "text-2xl sm:text-3xl lg:text-4xl"
              : "text-xl sm:text-2xl lg:text-3xl",
          )}
        >
          {reflectionTitle}
        </Heading>
        {theme && <p className="mb-4 text-center italic">{theme}</p>}
      </header>

      <AppMarkdown className={MARKDOWN_CLASS_NAME}>{lead}</AppMarkdown>

      {points.map((p) => (
        <section key={p.id ?? p.title}>
          <SectionHeading
            className={cn(
              HEADING_CLASS_NAME,
              "text-lg text-brand-teal sm:text-xl lg:text-2xl",
            )}
          >
            {p.symbol && <span aria-hidden="true">{p.symbol} </span>}
            {p.title}
          </SectionHeading>
          <AppMarkdown className={MARKDOWN_CLASS_NAME}>{p.content}</AppMarkdown>
          {p.highlightQuote && (
            <blockquote className="my-6 rounded-lg border-l-4 border-callout-accent bg-callout-bg-alt py-2 pr-4 pl-4 text-ink-muted italic">
              “{stripWrappingQuotes(p.highlightQuote)}”
            </blockquote>
          )}
        </section>
      ))}

      {closingPrayer && (
        <AppMarkdown className={MARKDOWN_CLASS_NAME}>
          {closingPrayer}
        </AppMarkdown>
      )}

      <footer className="mt-8 text-right text-base text-foreground-muted italic md:text-lg">
        <p>
          <strong className="font-bold">{t("author")}:</strong> {author}
        </p>
        {authorAffiliation && <p>{authorAffiliation}</p>}
      </footer>
    </article>
  );
}
