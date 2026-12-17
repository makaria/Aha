import { useEffect, useId, useRef, useState } from "react";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { SUPPORTED_LOCALES } from "@/i18n/catalogRegistry";
import { setLocale } from "@/i18n/localeStore";
import { useLocale, useT } from "@/i18n/react";

function LanguageIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <path d="M5 8l6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6" />
    </svg>
  );
}

/**
 * Web-tab-only language switcher. Hidden when only one locale is registered or when running
 * as an installed PWA / offline file (where the language is fixed by the artifact).
 */
export function LanguageSwitcher() {
  const { isInstalled, isOfflineFile } = usePWAInstall();
  const locale = useLocale();
  const t = useT();
  const popoverId = useId();
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;
    const onToggle = (event: Event) => {
      setOpen((event as ToggleEvent).newState === "open");
    };
    el.addEventListener("toggle", onToggle);
    return () => el.removeEventListener("toggle", onToggle);
  }, []);

  if (SUPPORTED_LOCALES.length < 2 || isInstalled || isOfflineFile) {
    return null;
  }

  const current = SUPPORTED_LOCALES.find((meta) => meta.code === locale) ?? SUPPORTED_LOCALES[0];
  const closePopover = () => popoverRef.current?.hidePopover?.();

  return (
    <div className="relative">
      <button
        type="button"
        popoverTarget={popoverId}
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={t("app.language")}
        title={t("app.language")}
        className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg border border-line bg-surface px-2 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <LanguageIcon />
      </button>
      <div
        id={popoverId}
        ref={popoverRef}
        popover="auto"
        role="menu"
        aria-label={t("app.language")}
        className="aha-popover w-40"
      >
        {SUPPORTED_LOCALES.map((meta) => {
          const active = meta.code === current.code;
          return (
            <button
              key={meta.code}
              type="button"
              role="menuitemradio"
              aria-checked={active}
              onClick={() => {
                closePopover();
                if (!active) void setLocale(meta.code);
              }}
              className={
                active
                  ? "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg bg-brand-soft px-2.5 py-1.5 text-left text-xs font-semibold text-brand-ink"
                  : "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-ink-secondary hover:bg-subtle hover:text-ink"
              }
            >
              <span>{meta.name}</span>
              {active && (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="h-3.5 w-3.5 shrink-0 text-brand-ink"
                >
                  <path
                    fillRule="evenodd"
                    d="M16.704 5.29a.75.75 0 010 1.06l-7.25 7.25a.75.75 0 01-1.06 0l-3.25-3.25a.75.75 0 111.06-1.06l2.72 2.719 6.72-6.72a.75.75 0 011.06 0z"
                    clipRule="evenodd"
                  />
                </svg>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
