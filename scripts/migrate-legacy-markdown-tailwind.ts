/**
 * Dry-run-first migration CLI that replaces legacy Tailwind utility classes in
 * raw HTML markdown posts with scoped self-contained CSS rules.
 *
 * Offline verification against JSON snapshots (no MongoDB required):
 *   node scripts/migrate-legacy-markdown-tailwind.ts --input-json posts_vi.json --input-json posts_en.json
 *
 * Payload Local API dry-run (default):
 *   PAYLOAD_CONFIG_PATH=payload.config.ts NODE_OPTIONS=--conditions=react-server payload run scripts/migrate-legacy-markdown-tailwind.ts
 *
 * Apply updates to MongoDB (run `pnpm db:backup` first!):
 *   PAYLOAD_CONFIG_PATH=payload.config.ts NODE_OPTIONS=--conditions=react-server payload run scripts/migrate-legacy-markdown-tailwind.ts --apply
 */

import fs from "node:fs";
import path from "node:path";
import { migrateLegacyMarkdownTailwind } from "../src/utils/legacy-markdown-tailwind-migrator.ts";

const PAGE_SIZE = 200;
const SUPPORTED_LOCALES = ["vi", "en"] as const;
type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

interface CliOptions {
  apply: boolean;
  help: boolean;
  inputJsonPaths: string[];
  locales: SupportedLocale[];
  reportPath: string | null;
  sampleDiffSlug: string | null;
}

interface SourcePostRecord {
  id: string;
  slug: string;
  locale: string;
  contentMode?: string | null;
  body: string | null | undefined;
}

interface ChangedPostReportEntry {
  id: string;
  slug: string;
  locale: string;
  migratedClasses: string[];
  unmappedClasses: string[];
  idempotent: boolean;
}

interface FailedUpdateEntry {
  id: string;
  slug: string;
  locale: string;
  message: string;
}

interface MigrationRunReport {
  mode: "offline-json-dry-run" | "payload-dry-run" | "payload-apply";
  postsInspected: number;
  postsSkippedNonMarkdown: number;
  postsWithBody: number;
  postsChanged: number;
  postsUpdated: number;
  postsFailed: number;
  idempotencyVerified: number;
  idempotencyFailures: number;
  uniqueMigratedClasses: string[];
  migratedClassPostCounts: Record<string, number>;
  unmappedClasses: Record<string, string[]>;
  perSourceCounts: Record<string, { inspected: number; changed: number }>;
  changedPosts: ChangedPostReportEntry[];
  failedUpdates: FailedUpdateEntry[];
}

function printUsage(): void {
  console.log(
    [
      "Usage: migrate-legacy-markdown-tailwind.ts [options]",
      "",
      "Options:",
      "  --input-json <path>    Run offline dry-run against a JSON snapshot (repeatable).",
      "  --locale <vi|en|all>   Locale scope in Payload mode (default: all).",
      "  --apply                Write migrated bodies to Payload MongoDB (dry-run by default).",
      "  --sample-diff <slug>   Print a before/after preview for a matching post slug.",
      "  --report <path>        Write a structured JSON migration report to <path>.",
      "  --help, -h             Show this help text.",
      "",
      "Safety reminder: always run `pnpm db:backup` before running with `--apply`.",
    ].join("\n"),
  );
}

function requireOptionValue(
  args: string[],
  index: number,
  flag: string,
): string {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function parseLocaleOption(raw: string): SupportedLocale[] {
  if (raw === "all") return [...SUPPORTED_LOCALES];
  if (raw === "vi" || raw === "en") return [raw];
  throw new Error(
    `Unsupported --locale value "${raw}". Expected vi, en, or all.`,
  );
}

function applyCliOption(
  argv: string[],
  index: number,
  options: CliOptions,
): number {
  const arg = argv[index];
  if (arg === "--help" || arg === "-h") {
    options.help = true;
    return 1;
  }
  if (arg === "--apply") {
    options.apply = true;
    return 1;
  }
  if (arg === "--input-json") {
    options.inputJsonPaths.push(
      requireOptionValue(argv, index, "--input-json"),
    );
    return 2;
  }
  if (arg === "--locale") {
    options.locales = parseLocaleOption(
      requireOptionValue(argv, index, "--locale"),
    );
    return 2;
  }
  if (arg === "--sample-diff") {
    options.sampleDiffSlug = requireOptionValue(argv, index, "--sample-diff");
    return 2;
  }
  if (arg === "--report") {
    options.reportPath = requireOptionValue(argv, index, "--report");
    return 2;
  }
  throw new Error(`Unsupported argument: ${arg}`);
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    apply: false,
    help: false,
    inputJsonPaths: [],
    locales: [...SUPPORTED_LOCALES],
    reportPath: null,
    sampleDiffSlug: null,
  };

  let index = 0;
  while (index < argv.length) {
    index += applyCliOption(argv, index, options);
  }

  if (options.apply && options.inputJsonPaths.length > 0) {
    throw new Error("--apply cannot be combined with --input-json.");
  }

  return options;
}

function inferLocaleLabel(filePath: string): string {
  const base = path.basename(filePath, path.extname(filePath));
  const match = base.match(/(?:^|[_-])(vi|en)$/i);
  if (match?.[1]) return match[1].toLowerCase();
  return base;
}

function loadPostsFromJsonFile(filePath: string): SourcePostRecord[] {
  const resolved = path.resolve(filePath);
  const raw = JSON.parse(fs.readFileSync(resolved, "utf8")) as unknown;
  const docs = Array.isArray(raw)
    ? raw
    : typeof raw === "object" &&
        raw !== null &&
        "docs" in raw &&
        Array.isArray((raw as { docs: unknown }).docs)
      ? (raw as { docs: unknown[] }).docs
      : null;

  if (!docs) {
    throw new Error(
      `Expected a JSON array or { docs: [] } object in ${resolved}`,
    );
  }

  const fallbackLocale = inferLocaleLabel(resolved);
  return docs.map((entry, idx) => {
    const record = (entry ?? {}) as Record<string, unknown>;
    const recordLocale =
      typeof record.locale === "string" && record.locale.trim().length > 0
        ? record.locale.trim()
        : fallbackLocale;
    return {
      id: typeof record.id === "string" ? record.id : `${recordLocale}-${idx}`,
      slug: typeof record.slug === "string" ? record.slug : `(no-slug-${idx})`,
      locale: recordLocale,
      contentMode:
        typeof record.contentMode === "string" ? record.contentMode : undefined,
      body: typeof record.body === "string" ? record.body : undefined,
    };
  });
}

function printSampleDiff(
  post: SourcePostRecord,
  originalBody: string,
  migratedBody: string,
  migratedClasses: string[],
): void {
  const styleMatch = migratedBody.match(
    /<style\b[^>]*data-legacy-migrated="true"[^>]*>[\s\S]*?<\/style>/i,
  );
  const originalLines = originalBody.split("\n");
  const migratedWithoutStyle = migratedBody.replace(
    /<style\b[^>]*data-legacy-migrated="true"[^>]*>[\s\S]*?<\/style>\n\n/,
    "",
  );
  const migratedLines = migratedWithoutStyle.split("\n");

  console.log(`\n=== Sample Diff: ${post.slug} (${post.locale}) ===`);
  console.log(
    `Migrated classes (${migratedClasses.length}): ${migratedClasses.join(", ")}`,
  );
  if (styleMatch?.[0]) {
    console.log("\nInjected style block:");
    console.log(styleMatch[0]);
  }

  const changedLinePairs: string[] = [];
  const maxLines = Math.max(originalLines.length, migratedLines.length);
  for (let i = 0; i < maxLines; i += 1) {
    const before = originalLines[i] ?? "";
    const after = migratedLines[i] ?? "";
    if (before !== after) {
      changedLinePairs.push(
        `L${i + 1}\n  - ${before.trim()}\n  + ${after.trim()}`,
      );
      if (changedLinePairs.length >= 12) break;
    }
  }

  console.log(`\nChanged HTML lines (showing up to 12):`);
  console.log(changedLinePairs.join("\n"));
}

function createEmptyReport(
  mode: MigrationRunReport["mode"],
): MigrationRunReport {
  return {
    mode,
    postsInspected: 0,
    postsSkippedNonMarkdown: 0,
    postsWithBody: 0,
    postsChanged: 0,
    postsUpdated: 0,
    postsFailed: 0,
    idempotencyVerified: 0,
    idempotencyFailures: 0,
    uniqueMigratedClasses: [],
    migratedClassPostCounts: {},
    unmappedClasses: {},
    perSourceCounts: {},
    changedPosts: [],
    failedUpdates: [],
  };
}

function isNonMarkdownContentMode(
  contentMode: string | null | undefined,
): boolean {
  return contentMode === "template" || contentMode === "blocks";
}

function recordUnmappedClasses(
  report: MigrationRunReport,
  slug: string,
  unmappedClasses: string[],
): void {
  for (const cls of unmappedClasses) {
    const slugs = report.unmappedClasses[cls];
    if (slugs) {
      slugs.push(slug);
    } else {
      report.unmappedClasses[cls] = [slug];
    }
  }
}

function incrementSourceCounter(
  report: MigrationRunReport,
  locale: string,
  changed: boolean,
): void {
  const entry = report.perSourceCounts[locale] ?? { inspected: 0, changed: 0 };
  entry.inspected += 1;
  if (changed) entry.changed += 1;
  report.perSourceCounts[locale] = entry;
}

function inspectPost(
  post: SourcePostRecord,
  report: MigrationRunReport,
  sampleDiffSlug: string | null,
): { shouldUpdate: boolean; nextBody: string } {
  report.postsInspected += 1;
  if (isNonMarkdownContentMode(post.contentMode)) {
    report.postsSkippedNonMarkdown += 1;
    incrementSourceCounter(report, post.locale, false);
    return { shouldUpdate: false, nextBody: "" };
  }
  if (typeof post.body !== "string" || post.body.length === 0) {
    incrementSourceCounter(report, post.locale, false);
    return { shouldUpdate: false, nextBody: "" };
  }

  report.postsWithBody += 1;
  const firstPass = migrateLegacyMarkdownTailwind(post.body);
  recordUnmappedClasses(
    report,
    `${post.locale}:${post.slug}`,
    firstPass.unmappedClasses,
  );

  if (!firstPass.changed) {
    incrementSourceCounter(report, post.locale, false);
    return { shouldUpdate: false, nextBody: post.body };
  }

  const secondPass = migrateLegacyMarkdownTailwind(firstPass.body);
  const isIdempotent =
    !secondPass.changed && secondPass.body === firstPass.body;

  report.postsChanged += 1;
  incrementSourceCounter(report, post.locale, true);

  if (isIdempotent) {
    report.idempotencyVerified += 1;
  } else {
    report.idempotencyFailures += 1;
  }

  for (const cls of firstPass.migratedClasses) {
    report.migratedClassPostCounts[cls] =
      (report.migratedClassPostCounts[cls] ?? 0) + 1;
  }

  report.changedPosts.push({
    id: post.id,
    slug: post.slug,
    locale: post.locale,
    migratedClasses: firstPass.migratedClasses,
    unmappedClasses: firstPass.unmappedClasses,
    idempotent: isIdempotent,
  });

  if (sampleDiffSlug && post.slug === sampleDiffSlug) {
    printSampleDiff(post, post.body, firstPass.body, firstPass.migratedClasses);
  }

  return { shouldUpdate: isIdempotent, nextBody: firstPass.body };
}

function finalizeReport(report: MigrationRunReport): void {
  report.uniqueMigratedClasses = Object.keys(
    report.migratedClassPostCounts,
  ).sort();
}

function printSummary(report: MigrationRunReport): void {
  const unmappedKeys = Object.keys(report.unmappedClasses).sort();
  const rows: readonly [string, string][] = [
    ["Mode", report.mode],
    ["Posts inspected", String(report.postsInspected)],
    ["Skipped (template/blocks)", String(report.postsSkippedNonMarkdown)],
    ["Posts with body", String(report.postsWithBody)],
    ["Posts requiring migration", String(report.postsChanged)],
    ["Posts updated in DB", String(report.postsUpdated)],
    ["Failed DB updates", String(report.postsFailed)],
    [
      "Unique Tailwind classes migrated",
      String(report.uniqueMigratedClasses.length),
    ],
    ["Unmapped Tailwind-like classes", String(unmappedKeys.length)],
    [
      "Idempotency check (pass 2)",
      `${report.idempotencyVerified}/${report.postsChanged} passed (${report.idempotencyFailures} failed)`,
    ],
  ];

  const labelWidth = Math.max(...rows.map(([label]) => label.length));
  console.log("\nLegacy Markdown Tailwind Migration Summary");
  console.log("-".repeat(labelWidth + 32));
  for (const [label, value] of rows) {
    console.log(`${label.padEnd(labelWidth)} : ${value}`);
  }

  console.log("\nBreakdown by locale/source:");
  for (const [source, counts] of Object.entries(report.perSourceCounts)) {
    console.log(
      `  - ${source}: ${counts.inspected} inspected, ${counts.changed} changed`,
    );
  }

  if (unmappedKeys.length > 0) {
    console.log("\nUnmapped Tailwind-like classes found:");
    for (const cls of unmappedKeys) {
      const slugs = report.unmappedClasses[cls] ?? [];
      console.log(
        `  - ${cls} (${slugs.length} posts): ${slugs.slice(0, 5).join(", ")}`,
      );
    }
  }

  if (report.mode !== "payload-apply") {
    console.log(
      "\nDry run only: no database documents were modified. Run `pnpm db:backup` before applying with `--apply`.",
    );
  }
}

function writeReportFile(reportPath: string, report: MigrationRunReport): void {
  const resolved = path.resolve(reportPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(`Report written to ${resolved}`);
}

async function runOfflineJsonMode(
  options: CliOptions,
): Promise<MigrationRunReport> {
  const report = createEmptyReport("offline-json-dry-run");
  for (const filePath of options.inputJsonPaths) {
    const posts = loadPostsFromJsonFile(filePath);
    for (const post of posts) {
      inspectPost(post, report, options.sampleDiffSlug);
    }
  }
  finalizeReport(report);
  return report;
}

interface PayloadLike {
  find: (args: {
    collection: "posts";
    depth: number;
    fallbackLocale: false;
    limit: number;
    locale: SupportedLocale;
    overrideAccess: boolean;
    page: number;
    sort: string;
  }) => Promise<{
    docs: {
      id: string;
      slug: string;
      contentMode?: string | null;
      body?: string | null;
    }[];
    hasNextPage: boolean;
  }>;
  update: (args: {
    collection: "posts";
    data: { body: string };
    depth: number;
    id: string;
    locale: SupportedLocale;
    overrideAccess: boolean;
  }) => Promise<unknown>;
  destroy: () => Promise<void>;
}

async function applyPostUpdate(
  payload: PayloadLike,
  record: SourcePostRecord,
  locale: SupportedLocale,
  nextBody: string,
  report: MigrationRunReport,
): Promise<void> {
  try {
    await payload.update({
      collection: "posts",
      data: { body: nextBody },
      depth: 0,
      id: record.id,
      locale,
      overrideAccess: true,
    });
    report.postsUpdated += 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    report.postsFailed += 1;
    report.failedUpdates.push({
      id: record.id,
      slug: record.slug,
      locale,
      message,
    });
    console.error(
      `Failed to update post ${record.slug} (${locale}, id=${record.id}): ${message}`,
    );
  }
}

async function processPayloadLocale(
  payload: PayloadLike,
  locale: SupportedLocale,
  options: CliOptions,
  report: MigrationRunReport,
): Promise<void> {
  let pageNumber = 1;
  while (true) {
    const result = await payload.find({
      collection: "posts",
      depth: 0,
      fallbackLocale: false,
      limit: PAGE_SIZE,
      locale,
      overrideAccess: true,
      page: pageNumber,
      sort: "id",
    });

    for (const doc of result.docs) {
      if (isNonMarkdownContentMode(doc.contentMode)) {
        report.postsInspected += 1;
        report.postsSkippedNonMarkdown += 1;
        incrementSourceCounter(report, locale, false);
        continue;
      }

      const record: SourcePostRecord = {
        id: String(doc.id),
        slug: doc.slug,
        locale,
        contentMode: doc.contentMode,
        body: doc.body,
      };
      const { shouldUpdate, nextBody } = inspectPost(
        record,
        report,
        options.sampleDiffSlug,
      );
      if (options.apply && shouldUpdate) {
        await applyPostUpdate(payload, record, locale, nextBody, report);
      }
    }

    if (!result.hasNextPage) break;
    pageNumber += 1;
  }
}

async function runPayloadMode(
  options: CliOptions,
): Promise<MigrationRunReport> {
  if (options.apply) {
    console.log(
      "Applying legacy markdown Tailwind migration. Ensure `pnpm db:backup` was completed first.",
    );
  }

  const [{ default: config }, { getPayload }] = await Promise.all([
    import("../payload.config.ts"),
    import("payload"),
  ]);
  const payload = (await getPayload({
    config,
    disableOnInit: true,
  })) as unknown as PayloadLike;
  const report = createEmptyReport(
    options.apply ? "payload-apply" : "payload-dry-run",
  );

  try {
    for (const locale of options.locales) {
      await processPayloadLocale(payload, locale, options, report);
    }
  } finally {
    await payload.destroy();
  }

  finalizeReport(report);
  return report;
}

const options = parseArgs(process.argv.slice(2));
if (options.help) {
  printUsage();
  process.exit(0);
}

const report =
  options.inputJsonPaths.length > 0
    ? await runOfflineJsonMode(options)
    : await runPayloadMode(options);

printSummary(report);

if (options.reportPath) {
  writeReportFile(options.reportPath, report);
}

if (report.idempotencyFailures > 0) {
  throw new Error(
    `Idempotency check failed on ${report.idempotencyFailures} post(s).`,
  );
}

if (report.postsFailed > 0) {
  throw new Error(`Migration had ${report.postsFailed} failed post update(s).`);
}
