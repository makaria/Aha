import { Link } from "@tanstack/react-router";
import { GAMES } from "@/config/games";
import { usePWA } from "@/hooks/usePWA";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { useShareMeta } from "@/hooks/useShareMeta";

export function Home() {
  useShareMeta({
    title: "Aha!",
    description: "Small interactive algorithm games for fun.",
  });
  const { canInstall, isInstalled, isOfflineFile, installApp } = usePWAInstall();
  const { offlineStatus } = usePWA();

  return (
    <section className="flex flex-1 flex-col justify-center py-6">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">Aha!</h1>
        <p className="mt-3 text-base text-ink-secondary sm:text-lg">
          Small interactive algorithm games for fun.
        </p>
        {!isOfflineFile && canInstall && (
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={() => void installApp()}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span>Install Aha! App (All Games)</span>
            </button>
          </div>
        )}
        {!isOfflineFile && isInstalled && (
          <p className="mt-3 text-xs font-medium text-brand-ink">
            Running as installed Aha! app ✓{offlineStatus === "ready" ? " · Offline ready" : ""}
          </p>
        )}
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-3">
        {GAMES.map((game) => (
          <Link
            key={game.to}
            to={game.to}
            className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-6 shadow-xs transition hover:border-brand-line hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-safe:hover:-translate-y-0.5"
          >
            <div>
              <span className="inline-block rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand-ink">
                {game.tag}
              </span>
              <h2 className="mt-3 text-lg font-semibold text-ink group-hover:text-brand-ink">
                {game.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{game.description}</p>
            </div>
            <span className="mt-5 inline-flex items-center text-sm font-medium text-brand-ink transition-transform group-hover:translate-x-0.5">
              Play <span aria-hidden="true">&rarr;</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
