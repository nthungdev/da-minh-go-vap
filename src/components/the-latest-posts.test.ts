import assert from "node:assert/strict";
import fs from "node:fs";
import * as nodeModule from "node:module";
import path from "node:path";
import test, { after, beforeEach } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  QueryClient,
  QueryObserver,
  type QueryObserverOptions,
} from "@tanstack/react-query";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import type { AppPost } from "@/definitions";

interface ResolveContext {
  parentURL?: string;
}

interface ResolveResult {
  url: string;
  shortCircuit?: boolean;
}

interface LoadResult {
  format: string;
  source: string;
  shortCircuit?: boolean;
}

type RegisterHooksFn = (hooks: {
  resolve: (
    specifier: string,
    context: ResolveContext,
    nextResolve: (specifier: string, context: ResolveContext) => ResolveResult,
  ) => ResolveResult;
  load: (
    url: string,
    context: Record<string, unknown>,
    nextLoad: (url: string, context: Record<string, unknown>) => LoadResult,
  ) => LoadResult;
}) => { deregister: () => void };

type StubGlobals = typeof globalThis & {
  __latestPostsQueryOptions?: QueryObserverOptions;
  __fetchAllPosts?: (args: unknown) => Promise<unknown>;
};

const stubGlobals = globalThis as StubGlobals;

const registerHooks = (
  nodeModule as unknown as { registerHooks: RegisterHooksFn }
).registerHooks;

const WORKSPACE_ROOT = process.cwd();

/** Components under test load for real; every other `@/components/*` is stubbed. */
const REAL_COMPONENTS = new Set([
  "components/the-latest-posts",
  "components/block-renderer",
]);

const STUB_SOURCES: Record<string, string> = {
  // Captures the options TheLatestPosts passes to useQuery so the test can
  // replay them against a real QueryClient.
  "@tanstack/react-query": `
    export const keepPreviousData = (previousData) => previousData;
    export function useQuery(options) {
      globalThis.__latestPostsQueryOptions = options;
      return { data: undefined, isError: false, isPending: true, refetch() {} };
    }
  `,
  "@/actions/post": `
    export const fetchAllPosts = (args) => globalThis.__fetchAllPosts(args);
    export const fetchPostsByHiddenTags = async () => ({ posts: [] });
  `,
  "next-intl": `
    export const useLocale = () => "vi";
    export const useTranslations = () => (key) => key;
  `,
  "next-intl/server": `export const getLocale = async () => "vi";`,
  component: `
    export default function Stub() { return null; }
    export const AppAccordionDefault = Stub;
    export const PostQueryFeedback = Stub;
  `,
};

function resolveWorkspaceTarget(
  baseDir: string,
  specifier: string,
): string | null {
  const target = path.resolve(baseDir, specifier);
  for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const candidate = `${target}${ext}`;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

function stub(name: string): ResolveResult {
  return { url: `stub:${name}`, shortCircuit: true };
}

const hookHandle = registerHooks({
  resolve(specifier, context, nextResolve) {
    const parent = context.parentURL ?? "";
    const fromComponentUnderTest =
      parent.endsWith("/the-latest-posts.tsx") ||
      parent.endsWith("/block-renderer.tsx");

    if (fromComponentUnderTest && specifier === "@tanstack/react-query") {
      return stub(specifier);
    }

    if (
      specifier === "@/actions/post" ||
      specifier === "next-intl" ||
      specifier === "next-intl/server"
    ) {
      return stub(specifier);
    }

    if (specifier === "next/image" || specifier === "next/link") {
      return stub("component");
    }

    if (specifier.startsWith("@/")) {
      const relative = specifier.slice(2);
      if (
        relative.startsWith("components/") &&
        !REAL_COMPONENTS.has(relative)
      ) {
        return stub("component");
      }
      const resolved = resolveWorkspaceTarget(
        path.join(WORKSPACE_ROOT, "src"),
        relative,
      );
      if (resolved) {
        return nextResolve(pathToFileURL(resolved).href, context);
      }
    }

    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("stub:")) {
      return {
        format: "module",
        source: STUB_SOURCES[url.slice("stub:".length)] ?? "",
        shortCircuit: true,
      };
    }

    if (url.endsWith(".tsx")) {
      const source = fs.readFileSync(fileURLToPath(url), "utf8");
      const transpiled = ts.transpileModule(source, {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          jsx: ts.JsxEmit.ReactJSX,
          target: ts.ScriptTarget.ES2022,
        },
      });
      return {
        format: "module",
        source: transpiled.outputText,
        shortCircuit: true,
      };
    }

    return nextLoad(url, context);
  },
});

after(() => {
  hookHandle.deregister();
});

const { default: TheLatestPosts } = await import("./the-latest-posts.tsx");
const { default: BlockRenderer } = await import("./block-renderer.tsx");

const STALE_TIME_MS = 60_000;

const POSTS = [
  { id: "1", slug: "first", title: "First post", thumbnail: null },
  { id: "2", slug: "second", title: "Second post", thumbnail: null },
];

beforeEach(() => {
  stubGlobals.__latestPostsQueryOptions = undefined;
  stubGlobals.__fetchAllPosts = async () => POSTS;
});

/** Server-renders TheLatestPosts and returns the options it passed to useQuery. */
function captureQueryOptions(props: Record<string, unknown>) {
  renderToStaticMarkup(createElement(TheLatestPosts, props));
  const options = stubGlobals.__latestPostsQueryOptions;
  assert.ok(options, "TheLatestPosts did not call useQuery");
  return options;
}

/**
 * Mounts a real QueryObserver with the captured options, as useQuery does on
 * the client, and counts how many times the query function runs.
 */
async function countFetchesOnMount(options: QueryObserverOptions) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  let fetchCount = 0;
  const observer = new QueryObserver(client, {
    ...options,
    queryFn: async () => {
      fetchCount += 1;
      return POSTS;
    },
  });
  const unsubscribe = observer.subscribe(() => {});
  await new Promise((resolve) => setTimeout(resolve, 0));
  unsubscribe();
  client.clear();
  return fetchCount;
}

test("passes the server render time to React Query as initialDataUpdatedAt", () => {
  const updatedAt = Date.now() - 5_000;
  const options = captureQueryOptions({
    initialPosts: POSTS,
    initialPostsUpdatedAt: updatedAt,
  });

  assert.equal(options.initialDataUpdatedAt, updatedAt);
  assert.equal(options.staleTime, STALE_TIME_MS);
  assert.deepEqual(options.initialData, POSTS);
});

test("ignores initialPostsUpdatedAt when there are no initialPosts", () => {
  const options = captureQueryOptions({
    initialPostsUpdatedAt: Date.now() - 5_000,
  });

  assert.equal(options.initialData, undefined);
  assert.equal(options.initialDataUpdatedAt, undefined);
  assert.equal(options.staleTime, undefined);
});

test("refetches on mount when the server posts are older than staleTime", async () => {
  const options = captureQueryOptions({
    initialPosts: POSTS,
    initialPostsUpdatedAt: Date.now() - STALE_TIME_MS - 1_000,
  });

  assert.equal(await countFetchesOnMount(options), 1);
});

test("does not refetch on mount when the server posts are fresh", async () => {
  const options = captureQueryOptions({
    initialPosts: POSTS,
    initialPostsUpdatedAt: Date.now() - 1_000,
  });

  assert.equal(await countFetchesOnMount(options), 0);
});

test("fetches on mount when there are no initialPosts", async () => {
  const options = captureQueryOptions({});

  assert.equal(await countFetchesOnMount(options), 1);
});

test("renders the posts layout, not the spinner, during SSR with server posts", () => {
  const html = renderToStaticMarkup(
    createElement(TheLatestPosts, {
      initialPosts: POSTS as unknown as AppPost[],
      initialPostsUpdatedAt: Date.now(),
    }),
  );

  // Child components are stubbed, so assert on the layout TheLatestPosts owns.
  assert.match(html, /lg:h-\[320px\]/);
  assert.doesNotMatch(html, /role="status"/);
});

async function renderLatestPostGridBlock(postCount: "4" | "5") {
  const element = (await BlockRenderer({
    block: { blockType: "latestPostGridBlock", postCount },
  } as unknown as Parameters<typeof BlockRenderer>[0])) as ReactElement<
    Record<string, unknown>
  >;
  assert.ok(element, "BlockRenderer returned null");
  return element.props;
}

test("latestPostGridBlock mapper stamps initialPostsUpdatedAt with the fetch time", async () => {
  const before = Date.now();
  const props = await renderLatestPostGridBlock("5");
  const after = Date.now();

  assert.equal(props.postCount, 5);
  assert.deepEqual(props.initialPosts, POSTS);
  assert.equal(typeof props.initialPostsUpdatedAt, "number");
  assert.ok(
    (props.initialPostsUpdatedAt as number) >= before &&
      (props.initialPostsUpdatedAt as number) <= after,
  );
});

test("latestPostGridBlock mapper leaves initialPostsUpdatedAt unset when the fetch fails", async () => {
  stubGlobals.__fetchAllPosts = async () => {
    throw new Error("database unavailable");
  };
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    const props = await renderLatestPostGridBlock("4");
    assert.equal(props.postCount, 4);
    assert.equal(props.initialPosts, undefined);
    assert.equal(props.initialPostsUpdatedAt, undefined);
  } finally {
    console.error = originalConsoleError;
  }
});
