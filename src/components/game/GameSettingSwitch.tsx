import { useId } from "react";
import { cn } from "@/lib";

export interface GameSettingSwitchProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  className?: string;
}

/**
 * Shared labeled switch row for per-game Settings panels and the shared Interface section.
 */
export function GameSettingSwitch({
  label,
  description,
  checked,
  onChange,
  className,
}: GameSettingSwitchProps) {
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const descId = `${baseId}-desc`;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      aria-describedby={descId}
      onClick={() => onChange(!checked)}
      className={cn(
        "flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        checked ? "border-brand-line bg-brand-soft/60" : "border-line bg-surface hover:bg-subtle",
        className,
      )}
    >
      <div className="min-w-0">
        <div id={labelId} className="text-xs font-semibold text-ink">
          {label}
        </div>
        <div id={descId} className="text-[11px] leading-snug text-ink-muted">
          {description}
        </div>
      </div>
      <span
        aria-hidden="true"
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-brand" : "bg-line-strong",
        )}
      >
        <span
          className={cn(
            "inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform",
            checked ? "translate-x-4.5" : "translate-x-0.5",
          )}
        />
      </span>
    </button>
  );
}
