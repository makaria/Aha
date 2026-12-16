import { useId, useState } from "react";
import { Button, GameUiSettingsSection } from "@/components";
import { cn } from "@/lib";
import {
  AI_STRATEGIES,
  AI_STRATEGY_LIST,
  clampGridSize,
  DEFAULT_GRID_SIZE,
  getTargetWallCount,
  MAX_GRID_SIZE,
  mayAddExtraWalls,
  MIN_GRID_SIZE,
  type ChatNoirConfig,
  type ChatNoirState,
  type Difficulty,
} from "../../engine";

const GRID_PRESETS = [7, 9, 11];

interface InspectorOption {
  key: "showHeatmap" | "showPaths" | "showWhatIf" | "showMindSteps" | "showCoords";
  label: string;
  description: string;
  svgOnly?: boolean;
}

const INSPECTOR_OPTIONS: InspectorOption[] = [
  {
    key: "showHeatmap",
    label: "Escape Heatmap",
    description: "Color tiles by steps to the nearest edge.",
  },
  {
    key: "showPaths",
    label: "Shortest Paths",
    description: "Highlight Neko's fastest escape routes.",
  },
  {
    key: "showWhatIf",
    label: "What-If Preview",
    description: "Hover (or hold on touch) a tile to preview Neko's response.",
    svgOnly: true,
  },
  {
    key: "showMindSteps",
    label: "Cat's Mind",
    description: "Step-by-step AI decision trace below the board.",
    svgOnly: true,
  },
  {
    key: "showCoords",
    label: "Coordinates",
    description: "Show (x, y) coordinates on every hex.",
    svgOnly: true,
  },
];

export interface SettingsPanelProps {
  state: ChatNoirState;
  config: ChatNoirConfig;
  useCanvas: boolean;
  onSelectDifficulty: (d: Difficulty) => void;
  onSelectGridSize: (size: number) => void;
  onUpdateConfig: (patch: Partial<ChatNoirConfig>) => void;
}

export function SettingsPanel({
  state,
  config,
  useCanvas,
  onSelectDifficulty,
  onSelectGridSize,
  onUpdateConfig,
}: SettingsPanelProps) {
  const baseId = useId();
  const [prevRows, setPrevRows] = useState(state.rows);
  const [customSize, setCustomSize] = useState(String(state.rows));
  if (state.rows !== prevRows) {
    setPrevRows(state.rows);
    setCustomSize(String(state.rows));
  }
  const activeStrategy = AI_STRATEGIES[state.difficulty];
  // Show the difficulty's fixed base wall count rather than the seed-dependent actual count:
  // on boards where the engine runs the canOptimalPlayerCatchCat tightening pass, extra walls
  // may be added on top of the target, so the count is displayed as a floor ("N+ walls").
  const wallCount = getTargetWallCount(state.rows, state.cols, state.difficulty);
  const mayAddWalls = mayAddExtraWalls(state.rows, state.cols);

  return (
    <div className="flex flex-col gap-4">
      {/* Difficulty + Algorithm Explanation */}
      <div>
        <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Difficulty &amp; AI Algorithm
        </h3>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Difficulty">
          {AI_STRATEGY_LIST.map((strategy) => (
            <button
              key={strategy.id}
              type="button"
              aria-pressed={state.difficulty === strategy.id}
              onClick={() => onSelectDifficulty(strategy.id)}
              className={cn(
                "min-h-9 cursor-pointer rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-0",
                state.difficulty === strategy.id
                  ? "bg-brand text-white"
                  : "bg-subtle text-ink-secondary hover:bg-hover",
              )}
            >
              {strategy.label}
            </button>
          ))}
        </div>
        <div className="mt-2 rounded-xl border border-line bg-subtle p-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 font-semibold text-ink">
            <span>{activeStrategy.algorithmName}</span>
            <span
              className="shrink-0 font-mono text-[11px] font-normal text-ink-muted"
              title={
                mayAddWalls
                  ? "Base wall count. On small boards, extra walls are added as decided by the canOptimalPlayerCatchCat check to keep the board winnable."
                  : undefined
              }
            >
              {wallCount}
              {mayAddWalls ? "+" : ""} walls
            </span>
          </div>
          <p className="mt-1 leading-relaxed text-ink-secondary">{activeStrategy.howItWorks}</p>
        </div>
      </div>

      {/* Grid Size */}
      <div className="border-t border-line pt-3">
        <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Grid Size ({state.rows}×{state.cols})
        </h3>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Grid size presets">
          {GRID_PRESETS.map((size) => (
            <button
              key={size}
              type="button"
              aria-pressed={state.rows === size && state.cols === size}
              onClick={() => {
                setCustomSize(String(size));
                onSelectGridSize(size);
              }}
              className={cn(
                "min-h-9 cursor-pointer rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-0",
                state.rows === size && state.cols === size
                  ? "bg-brand text-white"
                  : "bg-subtle text-ink-secondary hover:bg-hover",
              )}
            >
              {size}×{size}
            </button>
          ))}
        </div>
        <form
          className="mt-2 flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = clampGridSize(Number(customSize) || DEFAULT_GRID_SIZE);
            setCustomSize(String(parsed));
            onSelectGridSize(parsed);
          }}
        >
          <input
            aria-label="Custom grid size"
            type="number"
            inputMode="numeric"
            min={MIN_GRID_SIZE}
            max={MAX_GRID_SIZE}
            value={customSize}
            onChange={(e) => setCustomSize(e.target.value)}
            className="w-20 rounded-md border border-line-strong bg-surface px-2 py-1 text-xs text-ink"
          />
          <Button type="submit" variant="secondary" className="px-2.5 py-1 text-xs">
            Set Custom
          </Button>
        </form>
      </div>

      {/* Inspector */}
      <div className="border-t border-line pt-3">
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Inspector
        </h3>
        <div className="flex flex-col gap-1.5">
          {INSPECTOR_OPTIONS.filter((opt) => !opt.svgOnly || !useCanvas).map((opt) => {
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
        {useCanvas && (
          <p className="mt-2 text-[11px] text-ink-muted">
            Large boards use Canvas rendering; What-If, Cat&apos;s Mind, and Coordinates are
            available on smaller SVG boards.
          </p>
        )}
      </div>

      <GameUiSettingsSection prefs={config} onUpdatePrefs={onUpdateConfig} />
    </div>
  );
}
