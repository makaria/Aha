import type { ReactNode } from "react";
import { SoundToggleButton } from "./SoundToggleButton";

export interface OfflineGameShellProps {
  title: string;
  children: ReactNode;
}

/**
 * Minimal standalone shell for portable single-file offline HTML game builds.
 */
export function OfflineGameShell({ title, children }: OfflineGameShellProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <span className="text-sm font-bold tracking-tight text-ink sm:text-base">
            Aha! <span className="font-medium text-ink-muted">/ {title}</span>
          </span>
          <SoundToggleButton />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-3 py-4 sm:px-4 sm:py-5">
        {children}
      </main>
    </div>
  );
}
