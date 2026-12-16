import { useId, useState, type FormEvent } from "react";
import { Button, GameUiSettingsSection } from "@/components";
import { cn } from "@/lib";
import {
  clampDim,
  clampMines,
  detectPreset,
  MAX_DIM,
  maxMinesForBoard,
  MIN_DIM,
  PRESET_LIST,
  type MineSweeperConfig,
  type MineSweeperState,
  type PresetId,
} from "../../engine";

interface InspectorOption {
  key: "showProbabilities" | "showDeduced" | "showSolverMind";
  label: string;
  description: string;
}

const INSPECTOR_OPTIONS: InspectorOption[] = [
  {
    key: "showProbabilities",
    label: "Mine Probabilities",
    description: "Overlay exact CSP mine % on frontier tiles.",
  },
  {
    key: "showDeduced",
    label: "Deduced Moves",
    description: "Highlight guaranteed safe (green) and mine (red) tiles.",
  },
  {
    key: "showSolverMind",
    label: "Solver Mind",
    description: "Step-by-step CSP deduction trace below the board.",
  },
];

export interface SettingsPanelProps {
  state: MineSweeperState;
  config: MineSweeperConfig;
  onSelectPreset: (preset: Exclude<PresetId, "custom">) => void;
  onSelectCustomBoard: (rows: number, cols: number, mines: number) => void;
  onToggleNoGuess: () => void;
  onUpdateConfig: (patch: Partial<MineSweeperConfig>) => void;
}

export function SettingsPanel({
  state,
  config,
  onSelectPreset,
  onSelectCustomBoard,
  onToggleNoGuess,
  onUpdateConfig,
}: SettingsPanelProps) {
  const baseId = useId();
  const boardDimsKey = `${state.cols}x${state.rows}x${state.minesCount}`;
  const [dimsKey, setDimsKey] = useState(boardDimsKey);
  const [colsInput, setColsInput] = useState(String(state.cols));
  const [rowsInput, setRowsInput] = useState(String(state.rows));
  const [minesInput, setMinesInput] = useState(String(state.minesCount));
  const [prevPreset, setPrevPreset] = useState(state.preset);
  const [customOpen, setCustomOpen] = useState(state.preset === "custom");

  if (dimsKey !== boardDimsKey) {
    setDimsKey(boardDimsKey);
    setColsInput(String(state.cols));
    setRowsInput(String(state.rows));
    setMinesInput(String(state.minesCount));
  }
  if (state.preset !== prevPreset) {
    setPrevPreset(state.preset);
    setCustomOpen(state.preset === "custom");
  }

  const activePreset: PresetId = customOpen ? "custom" : state.preset;

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const c = clampDim(Number(colsInput) || state.cols);
    const r = clampDim(Number(rowsInput) || state.rows);
    const m = clampMines(Number(minesInput) || state.minesCount, r, c);
    setColsInput(String(c));
    setRowsInput(String(r));
    setMinesInput(String(m));
    setCustomOpen(detectPreset(r, c, m) === "custom");
    onSelectCustomBoard(r, c, m);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Presets */}
      <div>
        <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Board Preset
        </h3>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Difficulty preset">
          {PRESET_LIST.map((spec) => (
            <button
              key={spec.id}
              type="button"
              aria-pressed={activePreset === spec.id}
              onClick={() => {
                setCustomOpen(false);
                onSelectPreset(spec.id);
              }}
              className={cn(
                "flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-0",
                activePreset === spec.id
                  ? "bg-brand text-white"
                  : "bg-subtle text-ink-secondary hover:bg-hover",
              )}
            >
              <span>{spec.label}</span>
              <span
                className={cn(
                  "font-mono text-[10px] font-normal",
                  activePreset === spec.id ? "text-white/80" : "text-ink-muted",
                )}
              >
                {spec.cols}×{spec.rows} · {spec.mines}
              </span>
            </button>
          ))}
          <button
            type="button"
            aria-pressed={customOpen}
            onClick={() => setCustomOpen(true)}
            className={cn(
              "flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-0",
              customOpen ? "bg-brand text-white" : "bg-subtle text-ink-secondary hover:bg-hover",
            )}
          >
            <span>Custom</span>
            <span
              className={cn(
                "font-mono text-[10px] font-normal",
                customOpen ? "text-white/80" : "text-ink-muted",
              )}
            >
              {customOpen ? `${state.cols}×${state.rows} · ${state.minesCount}` : "Set your own"}
            </span>
          </button>
        </div>

        {/* Custom dimensions */}
        {customOpen && (
          <form
            className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-subtle p-3"
            onSubmit={handleCustomSubmit}
          >
            <label className="flex flex-1 items-center justify-between gap-2 text-xs font-medium text-ink">
              Cols
              <input
                type="number"
                inputMode="numeric"
                min={MIN_DIM}
                max={MAX_DIM}
                value={colsInput}
                onChange={(e) => setColsInput(e.target.value)}
                className="w-16 rounded-lg border border-line bg-surface px-2 py-1 text-center font-mono text-ink"
              />
            </label>
            <label className="flex flex-1 items-center justify-between gap-2 text-xs font-medium text-ink">
              Rows
              <input
                type="number"
                inputMode="numeric"
                min={MIN_DIM}
                max={MAX_DIM}
                value={rowsInput}
                onChange={(e) => setRowsInput(e.target.value)}
                className="w-16 rounded-lg border border-line bg-surface px-2 py-1 text-center font-mono text-ink"
              />
            </label>
            <label className="flex flex-1 items-center justify-between gap-2 text-xs font-medium text-ink">
              Mines
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={maxMinesForBoard(
                  Number(rowsInput) || state.rows,
                  Number(colsInput) || state.cols,
                )}
                value={minesInput}
                onChange={(e) => setMinesInput(e.target.value)}
                className="w-16 rounded-lg border border-line bg-surface px-2 py-1 text-center font-mono text-ink"
              />
            </label>
            <Button type="submit" variant="secondary" className="px-2.5 py-1 text-xs">
              Apply
            </Button>
          </form>
        )}
      </div>

      {/* No-Guess Mode */}
      <div className="border-t border-line pt-3">
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Board Generation
        </h3>
        <button
          type="button"
          role="switch"
          aria-checked={state.noGuess}
          aria-labelledby={`${baseId}-no-guess-label`}
          aria-describedby={`${baseId}-no-guess-desc`}
          onClick={onToggleNoGuess}
          className={cn(
            "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
            state.noGuess
              ? "border-brand-line bg-brand-soft/60"
              : "border-line bg-surface hover:bg-subtle",
          )}
        >
          <div className="min-w-0">
            <div id={`${baseId}-no-guess-label`} className="text-xs font-semibold text-ink">
              No-Guess Mode
            </div>
            <div id={`${baseId}-no-guess-desc`} className="text-[11px] leading-snug text-ink-muted">
              Guarantee logically solvable boards without 50/50 luck.
            </div>
          </div>
          <span
            aria-hidden="true"
            className={cn(
              "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
              state.noGuess ? "bg-brand" : "bg-line-strong",
            )}
          >
            <span
              className={cn(
                "inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform",
                state.noGuess ? "translate-x-4.5" : "translate-x-0.5",
              )}
            />
          </span>
        </button>
      </div>

      {/* CSP Solver Inspector */}
      <div className="border-t border-line pt-3">
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Solver Inspector
        </h3>
        <div className="flex flex-col gap-1.5">
          {INSPECTOR_OPTIONS.map((opt) => {
            const enabled = config[opt.key];
            const labelId = `${baseId}-label-${opt.key}`;
            const descId = `${baseId}-desc-${opt.key}`;
            return (
              <button
                key={opt.key}
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-labelledby={labelId}
                aria-describedby={descId}
                onClick={() => onUpdateConfig({ [opt.key]: !enabled })}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                  enabled
                    ? "border-brand-line bg-brand-soft/60"
                    : "border-line bg-surface hover:bg-subtle",
                )}
              >
                <div className="min-w-0">
                  <div id={labelId} className="text-xs font-semibold text-ink">
                    {opt.label}
                  </div>
                  <div id={descId} className="text-[11px] leading-snug text-ink-muted">
                    {opt.description}
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={cn(
                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                    enabled ? "bg-brand" : "bg-line-strong",
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform",
                      enabled ? "translate-x-4.5" : "translate-x-0.5",
                    )}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <GameUiSettingsSection prefs={config} onUpdatePrefs={onUpdateConfig} />
    </div>
  );
}
