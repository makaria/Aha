import { useState, type FormEvent } from "react";
import { Button, GameSettingSwitch, GameUiSettingsSection } from "@/components";
import { useT } from "@/i18n/react";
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

type InspectorCopyKey =
  | "game.mineSweeper.settings.inspector.probabilities.label"
  | "game.mineSweeper.settings.inspector.probabilities.description"
  | "game.mineSweeper.settings.inspector.deduced.label"
  | "game.mineSweeper.settings.inspector.deduced.description"
  | "game.mineSweeper.settings.inspector.mind.label"
  | "game.mineSweeper.settings.inspector.mind.description";

interface InspectorOption {
  key: "showProbabilities" | "showDeduced" | "showSolverMind";
  labelKey: InspectorCopyKey;
  descriptionKey: InspectorCopyKey;
}

const INSPECTOR_OPTIONS: InspectorOption[] = [
  {
    key: "showProbabilities",
    labelKey: "game.mineSweeper.settings.inspector.probabilities.label",
    descriptionKey: "game.mineSweeper.settings.inspector.probabilities.description",
  },
  {
    key: "showDeduced",
    labelKey: "game.mineSweeper.settings.inspector.deduced.label",
    descriptionKey: "game.mineSweeper.settings.inspector.deduced.description",
  },
  {
    key: "showSolverMind",
    labelKey: "game.mineSweeper.settings.inspector.mind.label",
    descriptionKey: "game.mineSweeper.settings.inspector.mind.description",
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
  const t = useT();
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
          {t("game.mineSweeper.settings.presetHeading")}
        </h3>
        <div
          className="grid grid-cols-3 gap-2"
          role="group"
          aria-label={t("game.mineSweeper.settings.presetGroupLabel")}
        >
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
                <span>{t(spec.labelKey)}</span>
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
            <span>{t("game.mineSweeper.settings.custom")}</span>
            <span
              className={cn(
                "font-mono text-[10px] font-normal",
                customOpen ? "text-brand-ink/80" : "text-ink-muted",
              )}
            >
              {customOpen
                ? `${state.cols}×${state.rows} · ${state.minesCount}`
                : t("game.mineSweeper.settings.customHint")}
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
              {t("game.mineSweeper.settings.colsLabel")}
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
              {t("game.mineSweeper.settings.rowsLabel")}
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
              {t("game.mineSweeper.settings.minesLabel")}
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
              {t("game.mineSweeper.settings.apply")}
            </Button>
          </form>
        )}
      </div>

      {/* No-Guess Mode */}
      <div className="border-t border-line pt-3">
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t("game.mineSweeper.settings.generationHeading")}
        </h3>
        <GameSettingSwitch
          label={t("game.mineSweeper.settings.noGuessLabel")}
          description={t("game.mineSweeper.settings.noGuessDescription")}
          checked={state.noGuess}
          onChange={() => onToggleNoGuess()}
        />
      </div>

      {/* CSP Solver Inspector */}
      <div className="border-t border-line pt-3">
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t("game.mineSweeper.settings.solverInspectorHeading")}
        </h3>
        <div className="flex flex-col gap-1.5">
          {INSPECTOR_OPTIONS.map((opt) => (
            <GameSettingSwitch
              key={opt.key}
              label={t(opt.labelKey)}
              description={t(opt.descriptionKey)}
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
