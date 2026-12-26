import type { ExtraProps } from "react-markdown";

type Element = NonNullable<ExtraProps["node"]>;

interface HastParent {
  children: ReadonlyArray<Element["children"][number] | { type: "doctype" }>;
}

/**
 * Text allowed before a lead image. After more than this the image starts below
 * the first screen of a phone and should stay lazy. The limit leaves room for
 * the daily gospel cards, which put about 1,150 characters of partly collapsed
 * text before a picture that is on the first screen.
 */
const MAX_TEXT_BEFORE_LEAD_IMAGE = 1200;

/** Elements that take no space for their text, or little until opened. */
const SKIPPED_TAGS = new Set([
  "style",
  "script",
  "template",
  "title",
  "details",
]);

interface LoadingProps {
  loading: "eager" | "lazy";
  fetchPriority?: "high";
}

/**
 * Loading attributes for an image that may be the largest one on the first
 * screen. A lazy image is not requested until layout, which delays the largest
 * contentful paint, so the lead image loads at once and every other one lazily.
 */
export function getImageLoadingProps(isLeadImage: boolean): LoadingProps {
  return isLeadImage
    ? { loading: "eager", fetchPriority: "high" }
    : { loading: "lazy" };
}

/** Yields the text nodes and images of a tree in reading order. */
function* walkContent(
  parent: HastParent,
): Generator<Element | { type: "text"; value: string }> {
  for (const child of parent.children) {
    if (child.type === "text") yield child;
    if (child.type !== "element" || SKIPPED_TAGS.has(child.tagName)) {
      continue;
    }
    if (child.tagName === "img") yield child;
    else yield* walkContent(child);
  }
}

/** Finds the first image, or null when too much text comes before it. */
function findLeadImage(tree: HastParent): Element | null {
  let textLength = 0;
  for (const node of walkContent(tree)) {
    if (node.type === "element") return node;
    textLength += node.value.trim().length;
    if (textLength > MAX_TEXT_BEFORE_LEAD_IMAGE) return null;
  }
  return null;
}

/**
 * Rehype plugin that makes the lead image of a text load at once. It replaces
 * an authored `loading="lazy"`: most articles come from an HTML snippet that
 * sets it on every image. Must run after `rehype-raw`, which turns raw HTML
 * into elements, and before plugins that rename `img` elements.
 */
export function rehypePrioritizeLeadImage() {
  return (tree: HastParent): void => {
    const image = findLeadImage(tree);
    if (image) Object.assign(image.properties, getImageLoadingProps(true));
  };
}
