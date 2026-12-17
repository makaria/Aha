import type { ReactNode } from "react";
import { useT } from "@/i18n/react";
import { A11yAnnouncer } from "../primitives/A11yAnnouncer";
import { SoundToggleButton } from "../primitives/SoundToggleButton";
import { DataRestoreNotice } from "./DataRestoreNotice";

export interface OfflineGameShellProps {
  title: string;
  children: ReactNode;
}

/**
 * Minimal standalone shell for portable single-file offline HTML game builds.
 */
export function OfflineGameShell({ title, children }: OfflineGameShellProps) {
  const t = useT();
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main-content" className="skip-link">
        {t("app.skipToContent")}
      </a>
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <h1 className="text-sm font-bold tracking-tight text-ink sm:text-base">
            Aha! <span className="font-medium text-ink-muted">/ {title}</span>
          </h1>
          <SoundToggleButton />
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-3 py-4 focus:outline-none sm:px-4 sm:py-5"
      >
        {children}
      </main>
      <DataRestoreNotice />
      <A11yAnnouncer />
    </div>
  );
}
