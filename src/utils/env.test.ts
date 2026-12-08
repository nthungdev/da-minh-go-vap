import assert from "node:assert/strict";
import test from "node:test";

const { validateEnvironment } = await import("./env.ts");

const VALID_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  PAYLOAD_SECRET: "secret",
  DATABASE_URI: "mongodb://localhost:27017/db",
  PAYLOAD_ADMIN_EMAIL: "admin@example.com",
  PAYLOAD_ADMIN_PASSWORD: "admin",
};

function failingNames(env: NodeJS.ProcessEnv): string[] {
  return validateEnvironment(env).errors.map((err) => err.name);
}

test("passes with only the required vars", () => {
  assert.deepEqual(failingNames(VALID_ENV), []);
});

test("S3 rules read S3_BUCKET from the passed env, not process.env", () => {
  delete process.env.S3_BUCKET;
  assert.deepEqual(failingNames({ ...VALID_ENV, S3_BUCKET: "bucket" }), [
    "S3_ACCESS_KEY_ID",
    "S3_SECRET",
    "S3_ENDPOINT",
  ]);

  process.env.S3_BUCKET = "bucket";
  try {
    assert.deepEqual(failingNames(VALID_ENV), []);
  } finally {
    delete process.env.S3_BUCKET;
  }
});

test("public URL vars are optional but must be http(s) URLs when set", () => {
  assert.deepEqual(
    failingNames({
      ...VALID_ENV,
      NEXT_PUBLIC_BASE_URL: "dongdaminhgovap.org",
      NEXT_PUBLIC_MEDIA_CDN_URL: "ftp://cdn.example.test",
    }),
    ["NEXT_PUBLIC_BASE_URL", "NEXT_PUBLIC_MEDIA_CDN_URL"],
  );
  assert.deepEqual(
    failingNames({
      ...VALID_ENV,
      NEXT_PUBLIC_BASE_URL: "http://localhost:3000",
      NEXT_PUBLIC_MEDIA_CDN_URL: "https://cdn.example.test",
    }),
    [],
  );
});

test("Firebase config is required only when analytics is enabled", () => {
  assert.deepEqual(
    failingNames({
      ...VALID_ENV,
      NEXT_PUBLIC_FIREBASE_ANALYTICS_ENABLED: "false",
    }),
    [],
  );
  assert.deepEqual(
    failingNames({
      ...VALID_ENV,
      NEXT_PUBLIC_FIREBASE_ANALYTICS_ENABLED: "true",
      NEXT_PUBLIC_FIREBASE_API_KEY: "key",
    }),
    [
      "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
      "NEXT_PUBLIC_FIREBASE_APP_ID",
      "NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID",
    ],
  );
});

test("Basic auth credentials are required only when BASIC_AUTH_ENABLED is true", () => {
  assert.deepEqual(
    failingNames({
      ...VALID_ENV,
      BASIC_AUTH_ENABLED: "false",
    }),
    [],
  );
  assert.deepEqual(
    failingNames({
      ...VALID_ENV,
      BASIC_AUTH_ENABLED: "true",
    }),
    ["AUTH_USER", "AUTH_PASSWORD"],
  );
  assert.deepEqual(
    failingNames({
      ...VALID_ENV,
      BASIC_AUTH_ENABLED: "true",
      AUTH_USER: "user",
      AUTH_PASSWORD: "password",
    }),
    [],
  );
});

test("REVALIDATION_SECRET is required only when NODE_ENV is production", () => {
  assert.deepEqual(failingNames({ ...VALID_ENV, NODE_ENV: "production" }), [
    "REVALIDATION_SECRET",
  ]);
  assert.deepEqual(failingNames({ ...VALID_ENV, NODE_ENV: "development" }), []);
  assert.deepEqual(failingNames({ ...VALID_ENV, NODE_ENV: "test" }), []);
  assert.deepEqual(
    failingNames({
      ...VALID_ENV,
      NODE_ENV: "production",
      REVALIDATION_SECRET: "revalidation-secret",
    }),
    [],
  );
});

test("REVALIDATION_SECRET error explains the production requirement", () => {
  const { errors } = validateEnvironment({
    ...VALID_ENV,
    NODE_ENV: "production",
  });
  assert.deepEqual(errors, [
    {
      name: "REVALIDATION_SECRET",
      error: "Required when NODE_ENV is production",
      description:
        "Shared secret for the x-revalidation-secret header on /api/revalidate (required when NODE_ENV is production)",
    },
  ]);
});

test("NEXT_PUBLIC_BASE_URL must use https in production unless it is loopback", () => {
  const production = {
    ...VALID_ENV,
    NODE_ENV: "production",
    REVALIDATION_SECRET: "revalidation-secret",
  } as NodeJS.ProcessEnv;
  for (const baseUrl of [
    "http://dongdaminhgovap.org",
    "http://127.0.0.1.evil.com",
    "http://localhost@evil.com",
  ]) {
    assert.deepEqual(
      failingNames({ ...production, NEXT_PUBLIC_BASE_URL: baseUrl }),
      ["NEXT_PUBLIC_BASE_URL"],
      baseUrl,
    );
  }
  for (const baseUrl of [
    "https://dongdaminhgovap.org",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://[::1]:3000",
  ]) {
    assert.deepEqual(
      failingNames({ ...production, NEXT_PUBLIC_BASE_URL: baseUrl }),
      [],
      baseUrl,
    );
  }
  assert.deepEqual(
    failingNames({
      ...VALID_ENV,
      NODE_ENV: "development",
      NEXT_PUBLIC_BASE_URL: "http://dev.example.test",
    }),
    [],
  );
});
