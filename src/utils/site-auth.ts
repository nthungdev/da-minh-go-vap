/** How long a visitor stays signed in after passing `/auth/basic`. */
export const SITE_AUTH_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

// `<expiry in unix seconds>.<hex HMAC-SHA256>`
const TOKEN_PATTERN = /^(\d{1,12})\.([0-9a-f]{64})$/;

const encoder = new TextEncoder();

export type SiteAuthSecrets = {
  /** HMAC key (`PAYLOAD_SECRET`). */
  secret: string | undefined;
  user: string | undefined;
  password: string | undefined;
};

/**
 * The credentials are part of the signed message, so changing the shared
 * password revokes every cookie issued for the old one.
 */
function buildMessage(expiresAt: string, user: string, password: string) {
  return encoder.encode(
    JSON.stringify(["site-auth", expiresAt, user, password]),
  );
}

function importKey(secret: string, usage: "sign" | "verify") {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

/**
 * Creates the value of the site-auth cookie.
 *
 * @returns the signed token, or null when a secret or credential is missing.
 */
export async function createSiteAuthToken(
  { secret, user, password }: SiteAuthSecrets,
  now = Date.now(),
): Promise<string | null> {
  if (!(secret && user && password)) return null;
  const expiresAt = String(Math.floor(now / 1000) + SITE_AUTH_MAX_AGE_SECONDS);
  const signature = await crypto.subtle.sign(
    "HMAC",
    await importKey(secret, "sign"),
    buildMessage(expiresAt, user, password),
  );
  return `${expiresAt}.${Buffer.from(signature).toString("hex")}`;
}

/** Whether the token was signed by this server and has not expired. */
export async function verifySiteAuthToken(
  token: string | undefined,
  { secret, user, password }: SiteAuthSecrets,
  now = Date.now(),
): Promise<boolean> {
  if (!(secret && user && password)) return false;
  const [, expiresAt, signature] = TOKEN_PATTERN.exec(token ?? "") ?? [];
  if (!(expiresAt && signature)) return false;
  if (Number(expiresAt) * 1000 <= now) return false;
  return crypto.subtle.verify(
    "HMAC",
    await importKey(secret, "verify"),
    Buffer.from(signature, "hex"),
    buildMessage(expiresAt, user, password),
  );
}
