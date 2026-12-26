import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { loadMenuCategoryPosts } from "./menu-category-posts-client.ts";

const posts = { "tag-1": [{ title: "Post", slug: "post" }] };

function mockFetch(respond: () => Response) {
  return mock.method(globalThis, "fetch", async () => respond());
}

describe("loadMenuCategoryPosts", () => {
  afterEach(() => {
    mock.restoreAll();
    mock.timers.reset();
  });

  // Each test uses its own locale because results are kept per locale.
  it("requests the posts once and reuses the promise", async () => {
    const fetchMock = mockFetch(() => Response.json(posts));

    const first = loadMenuCategoryPosts("vi");
    assert.equal(loadMenuCategoryPosts("vi"), first);
    assert.deepEqual(await first, posts);
    assert.equal(fetchMock.mock.callCount(), 1);
    assert.equal(fetchMock.mock.calls[0]?.arguments[0], "/api/menu-posts/vi");
  });

  it("keeps a failed load for a while, so React does not request in a loop", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    mock.method(console, "error", () => {});
    const failingFetch = mockFetch(() => new Response(null, { status: 500 }));

    const failed = loadMenuCategoryPosts("en");
    assert.deepEqual(await failed, {});
    assert.equal(loadMenuCategoryPosts("en"), failed);
    assert.equal(failingFetch.mock.callCount(), 1);

    failingFetch.mock.restore();
    mockFetch(() => Response.json(posts));
    mock.timers.tick(10_000);
    assert.deepEqual(await loadMenuCategoryPosts("en"), posts);
  });
});
