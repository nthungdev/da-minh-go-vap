import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import {
  getImageLoadingProps,
  rehypePrioritizeLeadImage,
} from "./lead-image.ts";

function render(markdown: string): string {
  return renderToStaticMarkup(
    createElement(
      Markdown,
      { rehypePlugins: [rehypeRaw, rehypePrioritizeLeadImage] },
      markdown,
    ),
  );
}

/** Returns the `<img>` tags of the rendered markdown. */
function renderImages(markdown: string): string[] {
  return render(markdown).match(/<img[^>]*>/g) ?? [];
}

describe("getImageLoadingProps", () => {
  it("loads only the lead image at once", () => {
    assert.deepEqual(getImageLoadingProps(true), {
      loading: "eager",
      fetchPriority: "high",
    });
    assert.deepEqual(getImageLoadingProps(false), { loading: "lazy" });
  });
});

describe("rehypePrioritizeLeadImage", () => {
  it("marks the first image and leaves later ones alone", () => {
    const [first, second] = renderImages(
      "Intro\n\n![a](/a.jpg)\n\n![b](/b.jpg)",
    );

    assert.match(first ?? "", /loading="eager"/);
    assert.match(first ?? "", /fetchPriority="high"/i);
    assert.doesNotMatch(second ?? "", /loading|fetchPriority/i);
  });

  it("finds an image nested in raw HTML and ignores style text before it", () => {
    const css = ".card { color: red; } ".repeat(50);
    const [image] = renderImages(
      `<style>${css}</style><div><figure><img src="/a.jpg"></figure></div>`,
    );

    assert.match(image ?? "", /loading="eager"/);
  });

  it("ignores the text of a collapsed section before the image", () => {
    const [image] = renderImages(
      `<details><p>${"word ".repeat(300)}</p></details><img src="/a.jpg">`,
    );

    assert.match(image ?? "", /loading="eager"/);
  });

  it("leaves an image lazy when a long text comes before it", () => {
    const [image] = renderImages(`${"word ".repeat(300)}\n\n![a](/a.jpg)`);

    assert.doesNotMatch(image ?? "", /loading/);
  });

  it("replaces an authored lazy attribute on the lead image only", () => {
    const [first, second] = renderImages(
      '<img src="/a.jpg" loading="lazy"><img src="/b.jpg" loading="lazy">',
    );

    assert.match(first ?? "", /loading="eager"/);
    assert.match(second ?? "", /loading="lazy"/);
  });

  it("accepts a text without images", () => {
    assert.deepEqual(renderImages("Only text"), []);
  });
});
