/**
 * Environment variable validation schema and utilities.
 * Validates required server and client environment variables at build/runtime
 * to prevent misconfigured deployments.
 */

interface EnvRule {
  name: string;
  required?: boolean;
  type?: "string" | "url" | "email";
  description?: string;
  validate?: (
    value: string | undefined,
    env: NodeJS.ProcessEnv,
  ) => string | null;
}

function validateHttpUrl(val: string | undefined): string | null {
  if (!val) return null;
  try {
    const { protocol } = new URL(val);
    if (protocol === "http:" || protocol === "https:") return null;
  } catch {
    // fall through to the error below
  }
  return "Must be an absolute http(s) URL";
}

// Keep in sync with LOOPBACK_HOSTS in src/payload/utils/data.ts.
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/**
 * Validates the public origin. In production it must use https unless it points
 * at a loopback host, because revalidatePath() refuses to send
 * REVALIDATION_SECRET over plain http and would otherwise skip every
 * revalidation at runtime.
 */
function validateBaseUrl(
  val: string | undefined,
  env: NodeJS.ProcessEnv,
): string | null {
  const urlError = validateHttpUrl(val);
  if (urlError || !val || env.NODE_ENV !== "production") return urlError;
  const { protocol, hostname } = new URL(val);
  return protocol === "http:" && !LOOPBACK_HOSTS.has(hostname)
    ? "Must use https in production (plain http is allowed only for loopback hosts)"
    : null;
}

function requiredWhenS3BucketSet(
  val: string | undefined,
  env: NodeJS.ProcessEnv,
): string | null {
  return env.S3_BUCKET && !val ? "Required when S3_BUCKET is set" : null;
}

function requiredWhenAnalyticsEnabled(
  val: string | undefined,
  env: NodeJS.ProcessEnv,
): string | null {
  return env.NEXT_PUBLIC_FIREBASE_ANALYTICS_ENABLED === "true" && !val
    ? "Required when NEXT_PUBLIC_FIREBASE_ANALYTICS_ENABLED is true"
    : null;
}

function requiredInProduction(
  val: string | undefined,
  env: NodeJS.ProcessEnv,
): string | null {
  return env.NODE_ENV === "production" && !val
    ? "Required when NODE_ENV is production"
    : null;
}

function requiredWhenBasicAuthEnabled(
  val: string | undefined,
  env: NodeJS.ProcessEnv,
): string | null {
  return env.BASIC_AUTH_ENABLED === "true" && !val
    ? "Required when BASIC_AUTH_ENABLED is true"
    : null;
}

const REQUIRED_SERVER_VARS: EnvRule[] = [
  {
    name: "PAYLOAD_SECRET",
    required: true,
    description: "Secret key for Payload CMS sessions and JWT encryption",
  },
  {
    name: "DATABASE_URI",
    required: true,
    description:
      "MongoDB connection URI (e.g. mongodb://user:pass@host:port/db)",
    validate: (val) => {
      if (
        val &&
        !val.startsWith("mongodb://") &&
        !val.startsWith("mongodb+srv://")
      ) {
        return "Must start with mongodb:// or mongodb+srv://";
      }
      return null;
    },
  },
  {
    name: "PAYLOAD_ADMIN_EMAIL",
    required: true,
    type: "email",
    description: "Initial administrator email address for Payload CMS",
    validate: (val) => {
      if (val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        return "Must be a valid email address";
      }
      return null;
    },
  },
  {
    name: "PAYLOAD_ADMIN_PASSWORD",
    required: true,
    description: "Initial administrator password for Payload CMS",
    validate: (val) => {
      if (val && val.length < 4) {
        return "Must be at least 4 characters long";
      }
      return null;
    },
  },
];

const CONDITIONAL_VARS: EnvRule[] = [
  {
    // Without it, Payload saves skip /api/revalidate and pages stay stale until
    // their ISR window expires. Local dev can run without it.
    name: "REVALIDATION_SECRET",
    description:
      "Shared secret for the x-revalidation-secret header on /api/revalidate (required when NODE_ENV is production)",
    validate: requiredInProduction,
  },
  {
    name: "AUTH_USER",
    description:
      "HTTP Basic Auth username for restricted pages (required when BASIC_AUTH_ENABLED is true)",
    validate: requiredWhenBasicAuthEnabled,
  },
  {
    name: "AUTH_PASSWORD",
    description:
      "HTTP Basic Auth password for restricted pages (required when BASIC_AUTH_ENABLED is true)",
    validate: requiredWhenBasicAuthEnabled,
  },
  {
    name: "S3_ACCESS_KEY_ID",
    description:
      "S3 / Cloudflare R2 access key ID (required when S3_BUCKET is provided)",
    validate: requiredWhenS3BucketSet,
  },
  {
    name: "S3_SECRET",
    description:
      "S3 / Cloudflare R2 secret access key (required when S3_BUCKET is provided)",
    validate: requiredWhenS3BucketSet,
  },
  {
    name: "S3_ENDPOINT",
    description:
      "S3 / Cloudflare R2 endpoint URL (required when S3_BUCKET is provided)",
    validate: requiredWhenS3BucketSet,
  },
];

// Optional because the code falls back to localhost / the original media URL when unset.
const OPTIONAL_URL_VARS: EnvRule[] = [
  {
    name: "NEXT_PUBLIC_BASE_URL",
    description: "Public site origin (e.g. https://dongdaminhgovap.org)",
    validate: validateBaseUrl,
  },
  {
    name: "NEXT_PUBLIC_MEDIA_CDN_URL",
    description: "Public CDN host serving the media bucket",
    validate: validateHttpUrl,
  },
];

const FIREBASE_ANALYTICS_VARS: EnvRule[] = [
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
  "NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID",
].map((name) => ({
  name,
  description: "Firebase web app config value",
  validate: requiredWhenAnalyticsEnabled,
}));

export interface EnvValidationResult {
  isValid: boolean;
  errors: Array<{ name: string; error: string; description?: string }>;
}

/**
 * Validates required environment variables according to configuration rules.
 *
 * @param env - Optional environment object to validate (defaults to `process.env`)
 * @returns Object indicating whether validation passed, with detailed error list.
 */
export function validateEnvironment(
  env: NodeJS.ProcessEnv = process.env,
): EnvValidationResult {
  const errors: Array<{
    name: string;
    error: string;
    description?: string;
  }> = [];

  const allRules = [
    ...REQUIRED_SERVER_VARS,
    ...CONDITIONAL_VARS,
    ...OPTIONAL_URL_VARS,
    ...FIREBASE_ANALYTICS_VARS,
  ];

  for (const rule of allRules) {
    const value = env[rule.name];

    if (rule.required && (!value || value.trim() === "")) {
      errors.push({
        name: rule.name,
        error: "Missing required environment variable",
        description: rule.description,
      });
      continue;
    }

    if (rule.validate) {
      const customError = rule.validate(value, env);
      if (customError) {
        errors.push({
          name: rule.name,
          error: customError,
          description: rule.description,
        });
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates environment variables at build or startup time.
 * If validation fails and `SKIP_ENV_VALIDATION` is not set, prints a descriptive
 * error summary and throws an Error to halt the build process.
 */
export function assertValidEnvironment(): void {
  if (process.env.SKIP_ENV_VALIDATION === "true") {
    console.warn(
      "⚠️  Skipping build-time environment variable validation (SKIP_ENV_VALIDATION=true).",
    );
    return;
  }

  const { isValid, errors } = validateEnvironment();

  if (!isValid) {
    const errorDetails = errors
      .map(
        (err) =>
          `  - \x1b[31m${err.name}\x1b[0m: ${err.error}${
            err.description ? ` (${err.description})` : ""
          }`,
      )
      .join("\n");

    const message = [
      "",
      "\x1b[1m\x1b[31m❌ Environment Variable Validation Failed!\x1b[0m",
      "The following required environment variables are missing or invalid:",
      errorDetails,
      "",
      "Please ensure these variables are defined in your .env / deployment environment.",
      "To skip validation temporarily during development, set SKIP_ENV_VALIDATION=true.",
      "",
    ].join("\n");

    console.error(message);
    throw new Error(
      `Build failed due to ${errors.length} missing or invalid environment variable(s).`,
    );
  }
}
