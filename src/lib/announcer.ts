export interface AnnouncementSnapshot {
  message: string;
  id: number;
}

const EMPTY_SNAPSHOT: AnnouncementSnapshot = { message: "", id: 0 };

let snapshot: AnnouncementSnapshot = EMPTY_SNAPSHOT;
const listeners = new Set<() => void>();

/**
 * Shared polite live-region announcer for shell/UI feedback (copy, save, replay, offline status,
 * route changes). Games route their move/board announcements through the shared
 * `GamePageFrame` live region instead, so the two never fire for the same event.
 */
export function announce(message: string): void {
  const text = message.trim();
  if (!text) return;
  snapshot = { message: text, id: snapshot.id + 1 };
  for (const listener of listeners) listener();
}

export function subscribeAnnouncements(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAnnouncementSnapshot(): AnnouncementSnapshot {
  return snapshot;
}

export function getAnnouncementServerSnapshot(): AnnouncementSnapshot {
  return EMPTY_SNAPSHOT;
}
