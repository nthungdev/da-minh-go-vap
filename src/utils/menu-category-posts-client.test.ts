import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { loadMenuCategoryPosts } from "./menu-category-posts-client.ts";

const posts = { "tag-1": [{ title: "Post", slug: "post" }] };

function mockFetch(respond: () => Response) {
  return mock.method(globalThis, "fetch", async () => respond());
}

describe("loadMenuCategoryPosts", () => {
  afterEach(() => mock.restoreAll());

  // Each test uses its own locale because results are kept per locale.
  it("requests the posts once and reuses the promise", async () => {
    const fetchMock = mockFetch(() => Response.json(posts));

    const first = loadMenuCategoryPosts("vi");
    assert.equal(loadMenuCategoryPosts("vi"), first);
    assert.deepEqual(await first, posts);
    assert.equal(fetchMock.mock.callCount(), 1);
    assert.equal(fetchMock.mock.calls[0]?.arguments[0], "/api/menu-posts/vi");
  });

  it("returns no posts on failure and tries again on the next call", async () => {
    mock.method(console, "error", () => {});
    mockFetch(() => new Response(null, { status: 500 }));
    assert.deepEqual(await loadMenuCategoryPosts("en"), {});

    mock.restoreAll();
    mockFetch(() => Response.json(posts));
    assert.deepEqual(await loadMenuCategoryPosts("en"), posts);
  });
});
