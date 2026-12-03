import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";
import {
  filterBreadcrumb as sharedFilterBreadcrumb,
  scrubEvent as sharedScrubEvent,
} from "@cyberlearn/lib/sentry/scrub-event";

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  return sharedScrubEvent(event);
}

export function filterBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  return sharedFilterBreadcrumb(breadcrumb);
}
