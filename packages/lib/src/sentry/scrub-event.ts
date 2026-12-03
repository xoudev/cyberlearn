/**
 * Structural subset of Sentry's ErrorEvent & Breadcrumb shapes so the scrubbing
 * logic lives once in @cyberlearn/lib without pulling @sentry/nextjs into the
 * shared package.
 */
export interface ScrubbableEvent {
  request?:
    | {
        url?: string | undefined;
        headers?: Record<string, string> | undefined;
        cookies?: Record<string, string> | undefined;
      }
    | undefined;
  message?: string | undefined;
  exception?:
    | {
        values?: { value?: string | undefined }[] | undefined;
      }
    | undefined;
  extra?: Record<string, unknown> | undefined;
  tags?: Record<string, unknown> | undefined;
  user?:
    | {
        email?: string | undefined;
        ip_address?: string | null | undefined;
        id?: string | number | undefined;
      }
    | undefined;
}

export interface ScrubbableBreadcrumb {
  category?: string | undefined;
  data?: Record<string, unknown> | undefined;
}

const EMAIL_REGEX = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
// Matches base64url tokens of 32+ chars - covers JWT segments, deletion tokens, etc.
const TOKEN_REGEX = /\b[A-Za-z0-9_-]{32,}\b/g;

function scrubString(input: string): string {
  return input.replace(EMAIL_REGEX, "[EMAIL]").replace(TOKEN_REGEX, "[TOKEN]");
}

function scrubObject(obj: unknown): unknown {
  if (typeof obj === "string") return scrubString(obj);
  if (Array.isArray(obj)) return obj.map(scrubObject);
  if (obj && typeof obj === "object") {
    const result: Record<string, unknown> = {};
    // Narrowed to non-null, non-array object above.
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      if (/^(email|password|token|authorization|cookie|set-cookie)$/i.test(key)) {
        result[key] = "[REDACTED]";
        continue;
      }
      result[key] = scrubObject(value);
    }
    return result;
  }
  return obj;
}

/**
 * Query parameters redacted by name. `token_hash` matters most: it is the
 * one-time credential in /auth/confirm?token_hash=...&type=recovery, so an
 * error thrown on that route used to ship a live password-reset token to a
 * processor outside the EU. Matching is prefix-insensitive to `_hash`, `_id`
 * and friends so a renamed parameter does not silently reopen the hole.
 */
const SENSITIVE_PARAM = /(token|code|secret|password|key|email|otp|signature|state)/i;

export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  // Redact PII query params from request URL
  if (event.request?.url) {
    try {
      const url = new URL(event.request.url);
      for (const name of [...url.searchParams.keys()]) {
        if (SENSITIVE_PARAM.test(name)) {
          url.searchParams.set(name, "[REDACTED]");
        }
      }
      // Backstop for anything not caught by name - a token in the path, or a
      // parameter nobody thought of. TOKEN_REGEX matches 32+ char base64url.
      event.request.url = scrubString(url.toString());
    } catch {
      // Invalid URL - scrub it as a plain string rather than drop the event.
      event.request.url = scrubString(event.request.url);
    }
  }

  if (event.request?.headers) {
    // scrubObject preserves the Record<string, string> shape of header maps.
    event.request.headers = scrubObject(event.request.headers) as typeof event.request.headers;
  }

  if (event.request?.cookies) {
    // SAFETY: Sentry types cookies as Record<string,string> but we replace with a
    // sentinel string to prevent any cookie value from leaking.
    (event.request as Record<string, unknown>).cookies = "[REDACTED]";
  }

  if (event.message) {
    event.message = scrubString(event.message);
  }

  if (event.exception?.values) {
    for (const exception of event.exception.values) {
      if (exception.value) {
        exception.value = scrubString(exception.value);
      }
    }
  }

  if (event.extra) {
    // scrubObject preserves the plain object structure of extra fields.
    event.extra = scrubObject(event.extra) as typeof event.extra;
  }

  if (event.tags) {
    // scrubObject preserves the plain object structure of tag maps.
    event.tags = scrubObject(event.tags) as typeof event.tags;
  }

  if (event.user) {
    delete event.user.email;
    delete event.user.ip_address;
    // Drop plain UUIDs (linkable to a person); preserve HMAC pseudonyms (64 hex chars).
    if (
      event.user.id &&
      typeof event.user.id === "string" &&
      /^[0-9a-f-]{36}$/i.test(event.user.id)
    ) {
      delete event.user.id;
    }
  }

  return event;
}

// Exported separately so it can be unit-tested without spinning up Sentry.
export function filterBreadcrumb<T extends ScrubbableBreadcrumb>(breadcrumb: T): T | null {
  if (
    breadcrumb.category === "navigation" ||
    breadcrumb.category === "fetch" ||
    breadcrumb.category === "xhr"
  ) {
    const url: unknown = breadcrumb.data?.url ?? breadcrumb.data?.to ?? "";
    // Drop breadcrumbs for sensitive RGPD endpoints to prevent PII appearing in replays.
    if (typeof url === "string" && /\/api\/me\/(delete|export)/.test(url)) {
      return null;
    }
  }
  return breadcrumb;
}
