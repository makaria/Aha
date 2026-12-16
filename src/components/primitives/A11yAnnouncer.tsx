import { useSyncExternalStore } from "react";
import {
  getAnnouncementServerSnapshot,
  getAnnouncementSnapshot,
  subscribeAnnouncements,
} from "@/lib/announcer";

/**
 * Persistent polite live region mounted once per page shell. Re-keying the inner span ensures
 * identical consecutive messages (e.g. "Copied!") are re-announced.
 */
export function A11yAnnouncer() {
  const { message, id } = useSyncExternalStore(
    subscribeAnnouncements,
    getAnnouncementSnapshot,
    getAnnouncementServerSnapshot,
  );
  return (
    <div
      data-live-announcement="app"
      className="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <span key={id}>{message}</span>
    </div>
  );
}
