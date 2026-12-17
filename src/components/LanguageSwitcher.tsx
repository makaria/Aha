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

  if (SUPPORTED_LOCALES.length < 2 || isInstalled || isOfflineFile) {
    return null;
  }

  const currentIndex = SUPPORTED_LOCALES.findIndex((meta) => meta.code === locale);
  const current = SUPPORTED_LOCALES[currentIndex] ?? SUPPORTED_LOCALES[0];
  const next = SUPPORTED_LOCALES[(currentIndex + 1) % SUPPORTED_LOCALES.length];

  return (
    <button
      type="button"
      onClick={() => {
        void setLocale(next.code);
      }}
      aria-label={t("app.language.switchLabel", { language: next.name })}
      title={t("app.language.buttonTitle", { current: current.name, next: next.name })}
      className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg border border-line bg-surface px-2 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <LanguageIcon />
    </button>
  );
}
