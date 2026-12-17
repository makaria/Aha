import { useSyncExternalStore } from "react";
import { useT } from "@/i18n/react";
import {
  dismissRestoreIssues,
  getRestoreIssues,
  subscribeRestoreIssues,
} from "@/lib/restoreNotice";

/**
 * Non-blocking prompt shown when persisted local data failed to parse on restore.
 * Invalid data is excluded from app state while raw storage remains untouched; this tells
 * the user why part of their data could not be loaded.
 */
export function DataRestoreNotice() {
  const t = useT();
  const issues = useSyncExternalStore(subscribeRestoreIssues, getRestoreIssues, getRestoreIssues);
  if (issues.length === 0) return null;
  return (
    <div
      role="alert"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md items-start justify-between gap-3 rounded-2xl border border-warn-line bg-warn-soft/95 px-3.5 py-2.5 text-xs text-warn-ink shadow-lg backdrop-blur-md sm:inset-x-auto sm:right-4 sm:bottom-4"
    >
      <div className="min-w-0">
        <p className="font-semibold">{t("app.restore.failedTitle")}</p>
        <p className="mt-0.5 leading-snug">{t("app.restore.failedDescription")}</p>
      </div>
      <button
        type="button"
        onClick={dismissRestoreIssues}
        className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold hover:bg-warn-line/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        {t("app.restore.dismiss")}
      </button>
    </div>
  );
}
