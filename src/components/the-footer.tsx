import Link from "next/link";
import { useTranslations } from "next-intl";
import { getLocale } from "next-intl/server";
import Markdown from "react-markdown";
import { FooterDecorativeWave } from "@/components/footer-decorative-wave";
import { SITE_FOOTER_ID } from "@/definitions/layout";
import type { Locale } from "@/i18n/config";
import { getFooter } from "@/payload/utils/queries";
import { cn } from "@/utils/common";

const footerLinkClassName =
  "rounded-sm text-primary-foreground underline-offset-4 transition-colors duration-150 hover:text-primary-foreground/90 hover:underline focus-visible:ring-2 focus-visible:ring-primary-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-primary focus-visible:outline-none active:text-primary-foreground/75 motion-reduce:transition-none";

export default async function TheFooter() {
  const locale = (await getLocale()) as Locale;
  const footer = await getFooter(locale);

  /**
   * Splits an array of external links into chunks for multi-column footer display.
   */
  const splitExternalLinks = (
    links: NonNullable<(typeof footer)["externalLinks"]>,
    chunkSize: number,
  ) => {
    const result: (typeof links)[] = [];
    for (let i = 0; i < links.length; i += chunkSize) {
      result.push(links.slice(i, i + chunkSize));
    }
    return result;
  };

  const chunkedExternalLinks = splitExternalLinks(
    footer.externalLinks ?? [],
    4,
  );

  return (
    <footer id={SITE_FOOTER_ID} className="@container">
      <FooterDecorativeWave />

      {/*
       * From `sm` up, the content is pulled up into the solid lower-left band of the wave,
       * the bottom ~32% of its 1440x278 viewBox. `--wave-overlap` sets both the negative margin
       * and the gradient stop, so the overlapping strip stays transparent and the primary fill
       * starts at the wave's bottom edge. The stop sits 2px early, inside the solid base, to hide
       * the antialiased seam. `cqw` tracks the footer width, which the SVG also scales with.
       *
       * Only the contact block enters the wave. The links would land on the lower-right ribbons,
       * so below `lg` they stack under the contact block, and from `lg` they sit beside it,
       * bottom-aligned and kept out of the overlap strip by `mt-(--wave-overlap)`.
       */}
      <div className="mt-[calc(-1*var(--wave-overlap))] bg-[linear-gradient(to_bottom,transparent_calc(var(--wave-overlap)-2px),var(--color-primary)_calc(var(--wave-overlap)-2px))] text-sm text-primary-foreground [--wave-overlap:0px] sm:[--wave-overlap:6.2cqw] md:text-base">
        <div className="mx-auto flex max-w-8xl flex-col gap-gutter px-4 py-section-sm [overflow-wrap:anywhere] sm:px-6 sm:pt-0 lg:flex-row lg:gap-x-section lg:px-8">
          <Contact
            name={footer.contact.name}
            phone={footer.contact.phone}
            email={footer.contact.email}
            address={footer.contact.address}
            marketingEmail={footer.contact.marketingEmail}
          />

          {chunkedExternalLinks.length > 0 && (
            <div className="flex flex-col gap-stack sm:flex-row sm:gap-gutter lg:mt-(--wave-overlap) lg:self-end">
              {chunkedExternalLinks.map((chunk) => {
                const chunkKey = chunk
                  .map((link) => link.id || link.url)
                  .join("|");
                return (
                  <div key={chunkKey} className="flex flex-col gap-1">
                    {chunk.map((link) => (
                      <div key={link.id || `${link.name}-${link.url}`}>
                        <Link
                          href={link.url}
                          className={cn(footerLinkClassName, "inline-block")}
                        >
                          {link.name}
                        </Link>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}

function Contact({
  name,
  phone,
  email,
  address,
  marketingEmail,
}: {
  name: string;
  phone: string;
  email: string;
  address: string;
  marketingEmail?: string | null;
}) {
  const t = useTranslations("contact");

  return (
    <div className="space-y-1">
      <p className="mb-1.5 text-base font-bold md:text-lg">{name}</p>
      <Markdown
        components={{
          a: ({ node: _node, ...props }) => (
            <a {...props} className={footerLinkClassName} />
          ),
        }}
      >
        {address}
      </Markdown>
      <p>
        {t("phoneLabel")}:{" "}
        <a href={`tel:${phone}`} className={footerLinkClassName}>
          {phone}
        </a>
      </p>
      <p>
        {t("emailLabel")}:{" "}
        <a href={`mailto:${email}`} className={footerLinkClassName}>
          {email}
        </a>
      </p>

      {marketingEmail && (
        <p>
          {t("marketingEmailLabel")}:{" "}
          <a href={`mailto:${marketingEmail}`} className={footerLinkClassName}>
            {marketingEmail}
          </a>
        </p>
      )}
    </div>
  );
}
