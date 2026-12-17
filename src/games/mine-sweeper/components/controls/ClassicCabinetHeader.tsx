import { useEffect, useState } from "react";
import { useT } from "@/i18n/react";
import { formatCounterTime, type GameStatus } from "../../engine";
import { useCabinetPressing } from "./CabinetPressingScope";

export interface ClassicCabinetHeaderProps {
  minesLeft: number;
  elapsedMs: number;
  getCurrentElapsedMs: () => number;
  timerKey: string;
  status: GameStatus;
  paused?: boolean;
  onReset: () => void;
}

function formatLedNumber(value: number): string {
  const clamped = Math.max(-99, Math.min(999, Math.trunc(value)));
  if (clamped < 0) {
    return `-${String(Math.abs(clamped)).padStart(2, "0")}`;
  }
  return String(clamped).padStart(3, "0");
}

function SmileyFace({ status, pressing }: { status: GameStatus; pressing: boolean }) {
  if (status === "win") {
    return (
      <svg aria-hidden="true" viewBox="0 0 28 28" className="h-6 w-6">
        <circle cx="14" cy="14" r="11.5" fill="#facc15" stroke="#18181b" strokeWidth="1.6" />
        {/* Classic cool sunglasses */}
        <path d="M5.2 10.5h17.6" stroke="#18181b" strokeWidth="1.6" />
        <rect x="6.8" y="9.8" width="6" height="4.4" rx="1.2" fill="#18181b" />
        <rect x="15.2" y="9.8" width="6" height="4.4" rx="1.2" fill="#18181b" />
        <path
          d="M9.5 18c1.3 1.7 3 2.5 4.5 2.5s3.2-.8 4.5-2.5"
          fill="none"
          stroke="#18181b"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (status === "lose") {
    return (
      <svg aria-hidden="true" viewBox="0 0 28 28" className="h-6 w-6">
        <circle cx="14" cy="14" r="11.5" fill="#facc15" stroke="#18181b" strokeWidth="1.6" />
        {/* X-eyes */}
        <path
          d="M8.5 9.8l3 3m0-3l-3 3M16.5 9.8l3 3m0-3l-3 3"
          stroke="#18181b"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Frown */}
        <path
          d="M9.5 20c1.3-1.6 3-2.3 4.5-2.3s3.2.7 4.5 2.3"
          fill="none"
          stroke="#18181b"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (pressing) {
    return (
      <svg aria-hidden="true" viewBox="0 0 28 28" className="h-6 w-6">
        <circle cx="14" cy="14" r="11.5" fill="#facc15" stroke="#18181b" strokeWidth="1.6" />
        <circle cx="10" cy="11" r="1.5" fill="#18181b" />
        <circle cx="18" cy="11" r="1.5" fill="#18181b" />
        {/* Classic surprised O-mouth while holding a tile */}
        <circle cx="14" cy="18.2" r="2.6" fill="none" stroke="#18181b" strokeWidth="1.7" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 28 28" className="h-6 w-6">
      <circle cx="14" cy="14" r="11.5" fill="#facc15" stroke="#18181b" strokeWidth="1.6" />
      <circle cx="10" cy="11.2" r="1.4" fill="#18181b" />
      <circle cx="18" cy="11.2" r="1.4" fill="#18181b" />
      <path
        d="M9.5 17.5c1.3 1.8 3 2.6 4.5 2.6s3.2-.8 4.5-2.6"
        fill="none"
        stroke="#18181b"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SmileyButton({ status, onReset }: { status: GameStatus; onReset: () => void }) {
  const pressing = useCabinetPressing();
  const t = useT();
  const statusSuffix =
    status === "win"
      ? t("game.mineSweeper.cabinet.boardClearedSuffix")
      : status === "lose"
        ? t("game.mineSweeper.cabinet.boardLostSuffix")
        : "";
  return (
    <button
      type="button"
      onClick={onReset}
      aria-label={`${t("game.mineSweeper.cabinet.startNewGame")}${statusSuffix}`}
      title={t("game.mineSweeper.cabinet.newBoardTitle")}
      className="ms-face-btn inline-flex h-10 w-10 cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <SmileyFace status={status} pressing={pressing} />
    </button>
  );
}

function CabinetTimer({
  status,
  elapsedMs,
  getCurrentElapsedMs,
  timerKey,
  paused = false,
}: {
  status: GameStatus;
  elapsedMs: number;
  getCurrentElapsedMs: () => number;
  timerKey: string;
  paused?: boolean;
}) {
  const t = useT();
  const [liveSec, setLiveSec] = useState(() => Math.floor(getCurrentElapsedMs() / 1000));

  useEffect(() => {
    if (status !== "playing" || paused) return;
    setLiveSec(Math.floor(getCurrentElapsedMs() / 1000));
    const id = window.setInterval(() => {
      setLiveSec(Math.floor(getCurrentElapsedMs() / 1000));
    }, 250);
    return () => window.clearInterval(id);
  }, [status, paused, timerKey, getCurrentElapsedMs]);

  const timeText =
    status === "playing"
      ? formatCounterTime(paused ? getCurrentElapsedMs() : liveSec * 1000)
      : formatCounterTime(status === "ready" ? 0 : elapsedMs);

  return (
    <div className="inline-flex items-center">
      <div
        aria-hidden="true"
        className="ms-lcd min-w-[66px] px-2 py-1 text-right font-mono text-2xl font-bold leading-none tracking-wider tabular-nums"
        title={t("game.mineSweeper.cabinet.elapsedTitle")}
      >
        {timeText}
      </div>
      <span role="timer" className="sr-only">
        {t("game.mineSweeper.cabinet.elapsedSeconds", { seconds: Math.floor(Number(timeText)) })}
      </span>
    </div>
  );
}

/**
 * Iconic classic Minesweeper header inside the beveled cabinet:
 * Red LED remaining mines counter (left), reactive smiley reset button (center), red LED timer (right).
 */
export function ClassicCabinetHeader({
  minesLeft,
  elapsedMs,
  getCurrentElapsedMs,
  timerKey,
  status,
  paused = false,
  onReset,
}: ClassicCabinetHeaderProps) {
  const t = useT();
  const minesText = formatLedNumber(minesLeft);

  return (
    <div className="ms-well mb-2.5 flex items-center justify-between gap-3 px-2.5 py-2">
      <div className="inline-flex items-center">
        <div
          aria-hidden="true"
          className="ms-lcd min-w-[66px] px-2 py-1 text-right font-mono text-2xl font-bold leading-none tracking-wider tabular-nums"
          title={t("game.mineSweeper.cabinet.minesRemainingTitle")}
        >
          {minesText}
        </div>
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {t("game.mineSweeper.cabinet.minesRemainingLabel", { count: minesLeft })}
        </span>
      </div>

      <SmileyButton status={status} onReset={onReset} />

      <CabinetTimer
        key={timerKey}
        status={status}
        elapsedMs={elapsedMs}
        getCurrentElapsedMs={getCurrentElapsedMs}
        timerKey={timerKey}
        paused={paused}
      />
    </div>
  );
}
