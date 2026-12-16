import { useState, type FormEvent } from "react";
import { Button, GameSettingSwitch, GameUiSettingsSection } from "@/components";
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
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Difficulty preset">
          {PRESET_LIST.map((spec) => {
            const active = activePreset === spec.id;
            return (
              <button
                key={spec.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCustomOpen(false);
                  onSelectPreset(spec.id);
                }}
                className={cn(
                  "flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-0",
                  active
                    ? "border-brand bg-brand-soft text-brand-ink"
                    : "border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink",
                )}
              >
                <span>{spec.label}</span>
                <span
                  className={cn(
                    "font-mono text-[10px] font-normal",
                    active ? "text-brand-ink/80" : "text-ink-muted",
                  )}
                >
                  {spec.cols}×{spec.rows} · {spec.mines}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={customOpen}
            onClick={() => setCustomOpen(true)}
            className={cn(
              "flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-0",
              customOpen
                ? "border-brand bg-brand-soft text-brand-ink"
                : "border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink",
            )}
          >
            <span>Custom</span>
            <span
              className={cn(
                "font-mono text-[10px] font-normal",
                customOpen ? "text-brand-ink/80" : "text-ink-muted",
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
        <GameSettingSwitch
          label="No-Guess Mode"
          description="Guarantee logically solvable boards without 50/50 luck."
          checked={state.noGuess}
          onChange={() => onToggleNoGuess()}
        />
      </div>

      {/* CSP Solver Inspector */}
      <div className="border-t border-line pt-3">
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Solver Inspector
        </h3>
        <div className="flex flex-col gap-1.5">
          {INSPECTOR_OPTIONS.map((opt) => (
            <GameSettingSwitch
              key={opt.key}
              label={opt.label}
              description={opt.description}
              checked={config[opt.key]}
              onChange={(next) => onUpdateConfig({ [opt.key]: next })}
            />
          ))}
        </div>
      </div>

      <GameUiSettingsSection prefs={config} onUpdatePrefs={onUpdateConfig} />
    </div>
  );
}
