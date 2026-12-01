import assert from "node:assert/strict";
import fs from "node:fs";
import * as nodeModule from "node:module";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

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

const hookHandle = registerHooks({
  resolve(specifier, context, nextResolve) {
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
      specifier === "next/image" ||
      specifier === "next/link" ||
      specifier === "next-intl"
    ) {
      return { url: `stub:${specifier}`, shortCircuit: true };
    }

    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("stub:")) {
      const mod = url.slice("stub:".length);
      if (mod === "next-intl") {
        return {
          format: "module",
          source: "export const useTranslations = () => (key) => key;",
          shortCircuit: true,
        };
      }
      return {
        format: "module",
        source: "export default function Stub() { return null; }",
        shortCircuit: true,
      };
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

const {
  default: KeywordTooltip,
  computeTooltipPosition,
  isNodeInsideTooltip,
  resolveTooltipTabAction,
  shouldPreventLinkNavigation,
} = await import("./keyword-tooltip.tsx");

test("computeTooltipPosition centers the card in viewport coordinates above the trigger", () => {
  const position = computeTooltipPosition({
    rect: { left: 320, width: 140, top: 400, bottom: 424 },
    viewportWidth: 1440,
    viewportHeight: 900,
    rem: 16,
  });

  // Trigger center is 390; 18rem card width is 288 -> left = 390 - 144 = 246.
  assert.equal(position.below, false);
  assert.equal(position.left, 246);
  assert.equal(position.bottom, 508);
  assert.equal(position.top, 432);
  assert.equal(position.arrow, 144);
});

test("computeTooltipPosition clamps near left and right viewport edges without overflow", () => {
  const leftEdge = computeTooltipPosition({
    rect: { left: 16, width: 140, top: 400, bottom: 424 },
    viewportWidth: 375,
    viewportHeight: 812,
    rem: 16,
  });

  assert.equal(leftEdge.left, 16);
  assert.equal(leftEdge.arrow, 70);
  assert.ok(leftEdge.left + 288 <= 375 - 16);

  const rightEdge = computeTooltipPosition({
    rect: { left: 1360, width: 60, top: 400, bottom: 424 },
    viewportWidth: 1440,
    viewportHeight: 900,
    rem: 16,
  });

  assert.equal(rightEdge.left, 1136);
  assert.equal(rightEdge.arrow, 254);
});

test("computeTooltipPosition flips below when space above is smaller than the card", () => {
  const nearTop = computeTooltipPosition({
    rect: { left: 320, width: 140, top: 120, bottom: 144 },
    viewportWidth: 1440,
    viewportHeight: 900,
    rem: 16,
  });
  assert.equal(nearTop.below, true);
  assert.equal(nearTop.top, 152);

  // Image card (~290px) does not fit in 250px above, so it flips below.
  const tallCard = computeTooltipPosition({
    rect: { left: 320, width: 140, top: 250, bottom: 274 },
    viewportWidth: 1440,
    viewportHeight: 900,
    rem: 16,
    dialogHeight: 290,
  });
  assert.equal(tallCard.below, true);

  // Short viewport where room above exceeds room below stays above.
  const shortViewport = computeTooltipPosition({
    rect: { left: 320, width: 140, top: 200, bottom: 220 },
    viewportWidth: 1440,
    viewportHeight: 300,
    rem: 16,
  });
  assert.equal(shortViewport.below, false);
});

test("isNodeInsideTooltip checks both inline container and portaled dialog", () => {
  const triggerNode = { id: "trigger" } as unknown as Node;
  const dialogLinkNode = { id: "dialog-link" } as unknown as Node;
  const outsideNode = { id: "outside" } as unknown as Node;

  const container = { contains: (node: Node | null) => node === triggerNode };
  const dialog = { contains: (node: Node | null) => node === dialogLinkNode };

  assert.equal(isNodeInsideTooltip(triggerNode, container, dialog), true);
  assert.equal(isNodeInsideTooltip(dialogLinkNode, container, dialog), true);
  assert.equal(isNodeInsideTooltip(outsideNode, container, dialog), false);
  assert.equal(isNodeInsideTooltip(null, container, dialog), false);
});

test("shouldPreventLinkNavigation opens on first touch tap and allows mouse or second tap", () => {
  assert.equal(
    shouldPreventLinkNavigation({
      isInsideLink: true,
      isOpen: false,
      pointerType: "touch",
    }),
    true,
  );
  assert.equal(
    shouldPreventLinkNavigation({
      isInsideLink: true,
      isOpen: false,
      pointerType: "pen",
    }),
    true,
  );
  assert.equal(
    shouldPreventLinkNavigation({
      isInsideLink: true,
      isOpen: true,
      pointerType: "touch",
    }),
    false,
  );
  assert.equal(
    shouldPreventLinkNavigation({
      isInsideLink: true,
      isOpen: false,
      pointerType: "mouse",
    }),
    false,
  );
  assert.equal(
    shouldPreventLinkNavigation({
      isInsideLink: true,
      isOpen: true,
      pointerType: "mouse",
    }),
    false,
  );
  assert.equal(
    shouldPreventLinkNavigation({
      isInsideLink: true,
      isOpen: false,
      pointerType: null,
      hoverNone: true,
    }),
    true,
  );
  assert.equal(
    shouldPreventLinkNavigation({
      isInsideLink: false,
      isOpen: false,
      pointerType: "touch",
    }),
    false,
  );
});

test("resolveTooltipTabAction routes Tab between inline trigger and portaled read-more link", () => {
  assert.equal(
    resolveTooltipTabAction({
      source: "trigger",
      key: "Tab",
      shiftKey: false,
      isOpen: true,
      hasReadMoreLink: true,
    }),
    "focus-link",
  );
  assert.equal(
    resolveTooltipTabAction({
      source: "trigger",
      key: "Tab",
      shiftKey: false,
      isOpen: true,
      hasReadMoreLink: false,
    }),
    "none",
  );
  assert.equal(
    resolveTooltipTabAction({
      source: "trigger",
      key: "Tab",
      shiftKey: false,
      isOpen: false,
      hasReadMoreLink: true,
    }),
    "none",
  );
  assert.equal(
    resolveTooltipTabAction({
      source: "trigger",
      key: "Tab",
      shiftKey: true,
      isOpen: true,
      hasReadMoreLink: true,
    }),
    "none",
  );
  assert.equal(
    resolveTooltipTabAction({
      source: "link",
      key: "Tab",
      shiftKey: true,
      isOpen: true,
      hasReadMoreLink: true,
    }),
    "focus-trigger",
  );
  assert.equal(
    resolveTooltipTabAction({
      source: "link",
      key: "Tab",
      shiftKey: false,
      isOpen: true,
      hasReadMoreLink: true,
    }),
    "exit-forward",
  );
  assert.equal(
    resolveTooltipTabAction({
      source: "link",
      key: "Enter",
      shiftKey: false,
      isOpen: true,
      hasReadMoreLink: true,
    }),
    "none",
  );
});

test("portaled dialog sets tabIndex=-1 so clicking non-interactive content retains tooltip focus", () => {
  const source = fs.readFileSync(
    path.join(WORKSPACE_ROOT, "src/components/keyword-tooltip.tsx"),
    "utf8",
  );
  assert.match(
    source,
    /role="dialog"[\s\S]{0,120}tabIndex=\{-1\}/,
    'expected role="dialog" container to declare tabIndex={-1}',
  );
});

test("KeywordTooltip renders cleanly during SSR without accessing document", () => {
  const html = renderToStaticMarkup(
    createElement(
      KeywordTooltip,
      {
        title: "Carlo Acutis",
        description: "Chân phước Carlo Acutis",
        imageUrl: "/api/media/file/carlo.jpg",
      },
      "Xem file PDF tại đây",
    ),
  );

  assert.match(html, /aria-haspopup="dialog"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /Xem file PDF tại đây/);
  assert.doesNotMatch(html, /role="dialog"/);
});
