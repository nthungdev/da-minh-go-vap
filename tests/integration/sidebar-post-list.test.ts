import assert from "node:assert/strict";
import fs from "node:fs";
import * as nodeModule from "node:module";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import tailwindcss from "@tailwindcss/postcss";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import postcss from "postcss";
import { createElement } from "react";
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

const registerHooks = (
  nodeModule as unknown as { registerHooks: RegisterHooksFn }
).registerHooks;

const WORKSPACE_ROOT = process.cwd();
const GLOBALS_CSS_PATH = path.resolve(
  WORKSPACE_ROOT,
  "src/app/(app)/globals.css",
);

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

const STUB_PREFIX = pathToFileURL(
  path.join(WORKSPACE_ROOT, "__test_stub__"),
).href;

const hookHandle = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier === "@/actions/post" ||
      specifier === "next/image" ||
      specifier === "next/link" ||
      specifier === "next-intl"
    ) {
      return {
        url: `${STUB_PREFIX}/${encodeURIComponent(specifier)}.mjs`,
        shortCircuit: true,
      };
    }

    if (specifier.startsWith("@/")) {
      const resolved = resolveWorkspaceTarget(
        path.join(WORKSPACE_ROOT, "src"),
        specifier.slice(2),
      );
      if (resolved) {
        return nextResolve(pathToFileURL(resolved).href, context);
      }
    }

    if (
      specifier.startsWith(".") &&
      context.parentURL?.startsWith("file://") &&
      !context.parentURL.includes("/node_modules/")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const resolved = resolveWorkspaceTarget(parentDir, specifier);
      if (resolved) {
        return nextResolve(pathToFileURL(resolved).href, context);
      }
    }

    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith(`${STUB_PREFIX}/`)) {
      const mod = decodeURIComponent(
        url.slice(`${STUB_PREFIX}/`.length, -".mjs".length),
      );
      if (mod === "next-intl") {
        return {
          format: "module",
          source:
            'export const useLocale = () => "vi"; export const useTranslations = () => (key) => key;',
          shortCircuit: true,
        };
      }
      if (mod === "next/link") {
        return {
          format: "module",
          source:
            'import { createElement } from "react"; export default function Link({ href, children, ...props }) { return createElement("a", { href, ...props }, children); }',
          shortCircuit: true,
        };
      }
      if (mod === "next/image") {
        return {
          format: "module",
          source:
            'import { createElement } from "react"; export default function Image({ src, alt, className }) { return createElement("img", { src, alt, className }); }',
          shortCircuit: true,
        };
      }
      if (mod === "@/actions/post") {
        return {
          format: "module",
          source:
            "export const fetchPostsByHiddenTags = async () => ({ posts: [], hasMore: false, totalDocs: 0, totalPages: 1, page: 1 });",
          shortCircuit: true,
        };
      }
    }

    if (url.endsWith(".tsx")) {
      const filePath = fileURLToPath(url);
      const source = fs.readFileSync(filePath, "utf8");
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

const { default: AppPostListAsync } = await import(
  "../../src/components/app-post-list-async.tsx"
);
const { default: PostGroupSkeleton } = await import(
  "../../src/components/post-group-skeleton.tsx"
);

function extractClassTokens(classAttr: string): string[] {
  return classAttr.trim().split(/\s+/).filter(Boolean);
}

const SAMPLE_POST: AppPost = {
  id: "post-1",
  title: "5 Câu Hỏi Đáp Về Cha Thánh Đa Minh",
  slug: "5-cau-hoi-dap-ve-cha-thanh-da-minh",
  hiddenTags: ["thanh-da-minh"],
  publishedAt: new Date("2026-11-30T00:00:00.000Z"),
  thumbnail: {
    id: "media-1",
    url: "/api/media/file/thanh-da-minh.jpg",
    alt: "Thánh Đa Minh",
    updatedAt: "2026-11-30T00:00:00.000Z",
    createdAt: "2026-11-30T00:00:00.000Z",
  },
  updatedAt: new Date("2026-11-30T00:00:00.000Z"),
  createdAt: new Date("2026-11-30T00:00:00.000Z"),
};

test("AppPostListAsync scopes fixed row height to lg:h-14 so mobile cards keep 16:9 thumbnails and visible titles", () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(AppPostListAsync, {
        title: "THÁNH ĐA MINH",
        hiddenTags: ["thanh-da-minh"],
        limit: 6,
        posts: [SAMPLE_POST],
      }),
    ),
  );

  const linkMatch = html.match(/<a\b[^>]*class="([^"]+)"[^>]*>/);
  assert.ok(linkMatch?.[1], "expected rendered AppPostCard link element");
  const linkClasses = extractClassTokens(linkMatch[1]);

  assert.equal(
    linkClasses.includes("h-14"),
    false,
    "expected no unconditional h-14 on sidebar post list cards (clips mobile 16:9 thumbnails)",
  );
  assert.ok(
    linkClasses.includes("lg:h-14"),
    "expected lg:h-14 to preserve compact 56px horizontal rows on desktop",
  );
  assert.ok(
    linkClasses.includes("flex-col") && linkClasses.includes("lg:flex-row"),
    "expected mobile flex-col stacking and desktop lg:flex-row layout",
  );

  const thumbMatch = html.match(/<div class="([^"]*aspect-video[^"]*)">/);
  assert.ok(thumbMatch?.[1], "expected 16:9 aspect-video thumbnail wrapper");
  const thumbClasses = extractClassTokens(thumbMatch[1]);
  assert.ok(
    thumbClasses.includes("lg:h-full") && thumbClasses.includes("lg:w-auto"),
    "expected desktop thumbnail to scale inside the 56px row height",
  );

  assert.match(
    html,
    /5 Câu Hỏi Đáp Về Cha Thánh Đa Minh/,
    "expected post title to render inside the card",
  );
});

test("AppPostListAsync pending skeleton and PostGroupSkeleton list mirror mobile 16:9 cards and desktop lg:h-14 rows", () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const pendingHtml = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(AppPostListAsync, {
        title: "THÁNH ĐA MINH",
        hiddenTags: ["thanh-da-minh"],
        limit: 3,
      }),
    ),
  );

  const suspenseHtml = renderToStaticMarkup(
    createElement(PostGroupSkeleton, {
      type: "list",
      limit: 3,
      title: "THÁNH ĐA MINH",
    }),
  );

  for (const [label, html] of [
    ["AppPostListAsync pending skeleton", pendingHtml],
    ["PostGroupSkeleton list", suspenseHtml],
  ] as const) {
    const classMatches = Array.from(html.matchAll(/class="([^"]+)"/g)).map(
      (match) => extractClassTokens(match[1] ?? ""),
    );

    const hasUnconditionalH14 = classMatches.some((tokens) =>
      tokens.includes("h-14"),
    );
    assert.equal(
      hasUnconditionalH14,
      false,
      `${label} must not clamp mobile skeleton rows with unconditional h-14`,
    );

    const responsiveRowCount = classMatches.filter(
      (tokens) =>
        tokens.includes("flex-col") &&
        tokens.includes("lg:flex-row") &&
        tokens.includes("lg:h-14"),
    ).length;
    assert.equal(
      responsiveRowCount,
      3,
      `${label} should render 3 responsive skeleton cards`,
    );

    const thumbCount = classMatches.filter(
      (tokens) =>
        tokens.includes("aspect-video") &&
        tokens.includes("lg:h-full") &&
        tokens.includes("lg:w-auto"),
    ).length;
    assert.equal(
      thumbCount,
      3,
      `${label} should reserve 16:9 thumbnail geometry for each mobile skeleton card`,
    );
  }
});

test("compiled Tailwind CSS emits lg:h-14 inside the lg media query", async () => {
  const sourceCss = fs.readFileSync(GLOBALS_CSS_PATH, "utf8");
  const result = await postcss([tailwindcss()]).process(sourceCss, {
    from: GLOBALS_CSS_PATH,
  });
  const root = postcss.parse(result.css);

  let foundScopedLgH14 = false;
  root.walkRules((rule) => {
    if (rule.selector !== ".lg\\:h-14") return;
    rule.walkAtRules("media", (atRule) => {
      if (!atRule.params.includes("64rem")) return;
      atRule.walkDecls("height", (decl) => {
        if (decl.value.includes("14")) {
          foundScopedLgH14 = true;
        }
      });
    });
  });

  assert.ok(
    foundScopedLgH14,
    "expected compiled CSS to scope .lg\\:h-14 height under @media (width >= 64rem)",
  );
});
