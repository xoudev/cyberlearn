import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { pseudonymize } from "./pseudonymize";
import { errorMessage, logger } from "@cyberlearn/lib/logger";
import { requestLogger } from "@/lib/request-logger";

// One retry covers a dropped packet without turning a Redis outage into a 4s stall.
const REDIS_RETRY = { retries: 1, backoff: () => 100 };
const LIMIT_TIMEOUT_MS = 1_000;

/** Extracts the client IP, preferring proxy-set edge headers over forgeable X-Forwarded-For. */
export function extractClientIp(headers: Headers): string {
  const vercelIp = headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) return vercelIp;
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded && forwarded.length > 0 ? forwarded : "unknown";
}

function buildAuthRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || !url.startsWith("https://")) return null;
  return new Redis({ url, token, retry: REDIS_RETRY });
}

/** The steps a person goes through before holding a session, each with its own budget. */
export type AuthAction = "sign-in" | "sign-up" | "resend-confirmation" | "password-reset";

/** Per-address and per-network budgets over a 15-minute sliding window. */
export const AUTH_BUDGETS: Readonly<
  Record<AuthAction, { readonly perAddress: number; readonly perNetwork: number }>
> = {
  "sign-in": { perAddress: 10, perNetwork: 100 },
  "sign-up": { perAddress: 5, perNetwork: 100 },
  "resend-confirmation": { perAddress: 3, perNetwork: 100 },
  "password-reset": { perAddress: 3, perNetwork: 100 },
};

interface AuthLimiters {
  address: Ratelimit;
  network: Ratelimit;
}

function buildAuthLimiters(redis: Redis): Record<AuthAction, AuthLimiters> {
  const pair = (action: AuthAction): AuthLimiters => ({
    address: new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(AUTH_BUDGETS[action].perAddress, "15 m"),
      prefix: `rl:web:auth:${action}:address`,
    }),
    network: new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(AUTH_BUDGETS[action].perNetwork, "15 m"),
      prefix: `rl:web:auth:${action}:network`,
    }),
  });
  return {
    "sign-in": pair("sign-in"),
    "sign-up": pair("sign-up"),
    "resend-confirmation": pair("resend-confirmation"),
    "password-reset": pair("password-reset"),
  };
}

const _authRedis = buildAuthRedis();
const authLimiters = _authRedis ? buildAuthLimiters(_authRedis) : null;

async function withTimeout<T>(work: Promise<T>, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} rate limit timed out after ${String(LIMIT_TIMEOUT_MS)}ms`));
        }, LIMIT_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Both keys pseudonymized: neither the address nor the IP is stored as typed. */
function authKeys(headers: Headers, email: string): { address: string; network: string } {
  const rawIp = extractClientIp(headers);
  return {
    address: pseudonymize(`${rawIp}\n${email.trim().toLowerCase()}`),
    network: pseudonymize(rawIp),
  };
}

async function logFailOpen(name: string, error: unknown): Promise<void> {
  const log = await requestLogger();
  log.error({ scope: "rate-limit", limiter: name, err: errorMessage(error) }, "check failed open");
}

/** Whether `action` may go ahead for `email` from the request's network (fail-open on Redis outage). */
export async function allowAuthAttempt(
  action: AuthAction,
  request: { headers: Headers },
  email: string,
): Promise<boolean> {
  if (!authLimiters) return true;
  const limiters = authLimiters[action];
  try {
    const keys = authKeys(request.headers, email);
    if (action === "sign-in") {
      const [address, network] = await withTimeout(
        Promise.all([
          limiters.address.limit(keys.address),
          limiters.network.getRemaining(keys.network),
        ]),
        `auth:${action}`,
      );
      return address.success && network.remaining > 0;
    }
    const [address, network] = await withTimeout(
      Promise.all([limiters.address.limit(keys.address), limiters.network.limit(keys.network)]),
      `auth:${action}`,
    );
    return address.success && network.success;
  } catch (error) {
    await logFailOpen(`auth:${action}`, error);
    return true;
  }
}

/** Counts a refused password against the network it came from. */
export async function recordSignInFailure(
  request: { headers: Headers },
  email: string,
): Promise<void> {
  if (!authLimiters) return;
  const limiters = authLimiters["sign-in"];
  try {
    const keys = authKeys(request.headers, email);
    await withTimeout(limiters.network.limit(keys.network), "auth:sign-in-failure");
  } catch (error) {
    await logFailOpen("auth:sign-in-failure", error);
  }
}

const IS_DEV = process.env.NODE_ENV === "development";

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  /** Unix timestamp (ms) when the window resets. */
  reset: number;
  /** Seconds until the client may retry. 0 when success. */
  retryAfterSeconds: number;
}

const PASS_THROUGH: RateLimitResult = {
  success: true,
  limit: Infinity,
  remaining: Infinity,
  reset: 0,
  retryAfterSeconds: 0,
};

let _redis: Redis | null = null;
let _warnedMissing = false;

function getRedis(): Redis | null {
  if (_redis) return _redis;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    if (!_warnedMissing) {
      logger.warn(
        { scope: "rate-limit" },
        "UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN not configured - rate limiting disabled (fail-open).",
      );
      _warnedMissing = true;
    }
    return null;
  }
  _redis = new Redis({ url, token, retry: REDIS_RETRY });
  return _redis;
}

const _limiters = new Map<string, Ratelimit>();

function getLimiter(key: string, factory: (redis: Redis) => Ratelimit): Ratelimit | null {
  const cached = _limiters.get(key);
  if (cached) return cached;
  const redis = getRedis();
  if (!redis) return null;
  const instance = factory(redis);
  _limiters.set(key, instance);
  return instance;
}

function toResult(r: {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}): RateLimitResult {
  return {
    ...r,
    retryAfterSeconds: r.success ? 0 : Math.max(0, Math.ceil((r.reset - Date.now()) / 1000)),
  };
}

type WindowDuration = Parameters<typeof Ratelimit.slidingWindow>[1];

/** Runs a sliding-window limiter with timeout and fail-open error logging. */
async function runSlidingLimiter(
  name: string,
  tokens: number,
  window: WindowDuration,
  key: string,
): Promise<RateLimitResult> {
  if (IS_DEV) return PASS_THROUGH;
  const limiter = getLimiter(
    name,
    (r) =>
      new Ratelimit({
        redis: r,
        limiter: Ratelimit.slidingWindow(tokens, window),
        prefix: `rl:${name}`,
      }),
  );
  if (!limiter) return PASS_THROUGH;
  try {
    return toResult(await withTimeout(limiter.limit(key), name));
  } catch (error) {
    await logFailOpen(name, error);
    return PASS_THROUGH;
  }
}

/** 3 contact form submissions per IP per 10 minutes. */
export async function checkContactForm(rawIp: string): Promise<RateLimitResult> {
  return runSlidingLimiter("contact", 3, "10 m", pseudonymize(rawIp));
}

/** 5 Q&A posts (questions or answers) per user per minute. */
export function checkQaSubmission(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("qa", 5, "1 m", userId);
}

/** 30 writes per user per hour that notify another learner (friends, note shares, ticket replies). */
export function checkNotifyingWrite(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("notify", 30, "1 h", userId);
}

/** 10 tournament flags per user per minute. */
export function checkFlagSubmission(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("flag", 10, "1 m", userId);
}

/** 20 hint reveals per user per hour. */
export function checkHintReveal(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("hint", 20, "1 h", userId);
}

function dataExportLimiter(): Ratelimit | null {
  return getLimiter(
    "export",
    (r) =>
      new Ratelimit({
        redis: r,
        limiter: Ratelimit.slidingWindow(1, "24 h"),
        prefix: "rl:export",
      }),
  );
}

/** 1 data export per user per 24 hours. */
export function checkDataExport(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("export", 1, "24 h", userId);
}

/** Gives back the export a failed attempt used up. Never throws. */
export async function releaseDataExport(userId: string): Promise<void> {
  if (IS_DEV) return;
  const limiter = dataExportLimiter();
  if (!limiter) return;
  try {
    await withTimeout(limiter.resetUsedTokens(userId), "export:release");
  } catch (error) {
    const log = await requestLogger();
    log.error({ scope: "rate-limit", err: errorMessage(error) }, "export budget not released");
  }
}

/** 3 deletion requests per user per 24 hours. */
export function checkAccountDeletionRequest(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("deletion", 3, "24 h", userId);
}

/** 5 "close my other sessions" per user per 15 minutes. */
export function checkSessionsSignOut(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("sessions:sign-out", 5, "15 m", userId);
}

/** 5 password-change attempts per user per 15 minutes. */
export function checkPasswordChange(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("password:change", 5, "15 m", userId);
}

/** 20 class exports per teacher per hour. */
export function checkClassExport(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("class:export", 20, "1 h", userId);
}

/** 30 private messages per user per minute. */
export function checkMessageSend(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("messages:send", 30, "1 m", userId);
}

/** 10 message requests per user per hour. */
export function checkMessageRequest(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("messages:request", 10, "1 h", userId);
}

/** 10 note imports per user per hour (first batch). */
export function checkNoteImport(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("notes:import", 10, "1 h", userId);
}

/** 60 note import batches per user per hour (unconditional across every batch). */
export function checkNoteImportBatch(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("notes:import:batch", 60, "1 h", userId);
}

/** 30 note PDFs per user per hour. */
export function checkNotePdf(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("notes:pdf", 30, "1 h", userId);
}

/** 30 module revision sheet PDFs per user per hour. */
export function checkModuleSheetPdf(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("sheet:pdf", 30, "1 h", userId);
}

/** 30 certificate downloads per user per hour. */
export function checkCertificateDownload(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("certificate:download", 30, "1 h", userId);
}

/** 120 global search queries per user per minute. */
export function checkSearch(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("search", 120, "1 m", userId);
}

/** 30 lessons finished per user per hour. */
export function checkLessonCompletion(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("lesson:complete", 30, "1 h", userId);
}

/** 10 quiz starts per user per hour. */
export function checkQuizStart(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("quiz:start", 10, "1 h", userId);
}

/** 20 quiz submissions per user per hour. */
export function checkQuizSubmit(userId: string): Promise<RateLimitResult> {
  return runSlidingLimiter("quiz:submit", 20, "1 h", userId);
}
