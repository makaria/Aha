import { useT } from "@/i18n/react";

export function Footer() {
  const t = useT();
  return (
    <footer className="border-t border-line py-5 text-center text-sm text-ink-muted">
      <span>{t("app.footer.sourceCode")}</span>
      <a
        href="https://github.com/makaria/Aha"
        target="_blank"
        rel="noreferrer"
        className="rounded-sm font-medium text-brand-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        GitHub <span className="sr-only">(opens in a new tab)</span>
      </a>
    </footer>
  );
}
