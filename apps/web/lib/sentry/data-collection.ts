import type { init } from "@sentry/nextjs";
import { SENTRY_DATA_COLLECTION as SHARED_DATA_COLLECTION } from "@cyberlearn/lib/sentry/data-collection";

// The type lives in @sentry/core, which @sentry/nextjs does not re-export.
type DataCollection = NonNullable<NonNullable<Parameters<typeof init>[0]>["dataCollection"]>;

export const SENTRY_DATA_COLLECTION: DataCollection = SHARED_DATA_COLLECTION;
