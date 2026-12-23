import type { ExtraProps } from "react-markdown";

type Element = NonNullable<ExtraProps["node"]>;

/** Any hast node with children: the document root or an element. */
interface HastParent {
  children: ReadonlyArray<Element["children"][number] | { type: "doctype" }>;
}

/** Wrapper class editors use for wide banner images in page text blocks. */
const BANNER_WRAPPER_CLASS = "md-image";

/** Internal tag name that the markdown renderer maps to its banner image. */
export const BANNER_IMAGE_TAG = "banner-image";

function isBannerWrapper(element: Element): boolean {
  const className = element.properties.className;
  return Array.isArray(className) && className.includes(BANNER_WRAPPER_CLASS);
}

function markBannerImages(parent: HastParent, insideBanner: boolean): void {
  for (const child of parent.children) {
    if (child.type !== "element") continue;

    if (
      insideBanner &&
      child.tagName === "img" &&
      child.properties.width === undefined &&
      child.properties.height === undefined
    ) {
      child.tagName = BANNER_IMAGE_TAG;
    }
    markBannerImages(child, insideBanner || isBannerWrapper(child));
  }
}

/**
 * Rehype plugin that renames images inside a `.md-image` wrapper to
 * `BANNER_IMAGE_TAG`, so the markdown renderer can stretch them.
 * Images with an authored width or height are left alone.
 * Must run after `rehype-raw`, which turns raw HTML into elements.
 */
export function rehypeMarkBannerImages() {
  return (tree: HastParent): void => markBannerImages(tree, false);
}
