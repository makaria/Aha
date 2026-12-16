import { cn } from "@/lib";
import type { GameOverStatusProps } from "./GameOverStatus.types";

/**
 * Game-over status presentation, split from the banner's interactive actions:
 * - `liveOnly`: a persistent polite live region that announces the result sentence and stays
 *   mounted even while the banner is hidden or dismissed.
 * - visual mode: the title/subtitle text block placed inside `GameOverBanner`.
 */
export function GameOverStatus({
  tone,
  title,
  subtitle,
  announcement,
  visible,
  liveOnly = false,
}: GameOverStatusProps) {
  if (liveOnly) {
    return (
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {visible ? (announcement ?? "") : ""}
      </div>
    );
  }

  const isWin = tone === "win";
  return (
    <div className="pr-2">
      <div className={cn("text-sm font-bold", isWin && "text-brand-ink")}>{title}</div>
      <p className="text-[11px]">{subtitle}</p>
    </div>
  );
}
