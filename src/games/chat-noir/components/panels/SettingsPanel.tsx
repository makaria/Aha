import { useState, type FormEvent } from "react";
import { Button, GameSettingSwitch, GameUiSettingsSection } from "@/components";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import {
  AI_STRATEGIES,
  AI_STRATEGY_LIST,
  clampGridSize,
  getTargetWallCount,
  MAX_GRID_SIZE,
  mayAddExtraWalls,
  MIN_GRID_SIZE,
  type ChatNoirConfig,
  type ChatNoirState,
  type Difficulty,
} from "../../engine";

const GRID_PRESETS = [7, 9, 11, 13];

type InspectorCopyKey =
  | "game.chatNoir.settings.inspector.heatmap.label"
  | "game.chatNoir.settings.inspector.heatmap.description"
  | "game.chatNoir.settings.inspector.shortestPaths.label"
  | "game.chatNoir.settings.inspector.shortestPaths.description"
  | "game.chatNoir.settings.inspector.whatIf.label"
  | "game.chatNoir.settings.inspector.whatIf.description"
  | "game.chatNoir.settings.inspector.mind.label"
  | "game.chatNoir.settings.inspector.mind.description"
  | "game.chatNoir.settings.inspector.coords.label"
  | "game.chatNoir.settings.inspector.coords.description";

interface InspectorOption {
  key: "showHeatmap" | "showPaths" | "showWhatIf" | "showMindSteps" | "showCoords";
  labelKey: InspectorCopyKey;
  descriptionKey: InspectorCopyKey;
  svgOnly?: boolean;
}

const INSPECTOR_OPTIONS: InspectorOption[] = [
  {
    key: "showHeatmap",
    labelKey: "game.chatNoir.settings.inspector.heatmap.label",
    descriptionKey: "game.chatNoir.settings.inspector.heatmap.description",
  },
  {
    key: "showPaths",
    labelKey: "game.chatNoir.settings.inspector.shortestPaths.label",
    descriptionKey: "game.chatNoir.settings.inspector.shortestPaths.description",
  },
  {
    key: "showWhatIf",
    labelKey: "game.chatNoir.settings.inspector.whatIf.label",
    descriptionKey: "game.chatNoir.settings.inspector.whatIf.description",
    svgOnly: true,
  },
  {
    key: "showMindSteps",
    labelKey: "game.chatNoir.settings.inspector.mind.label",
    descriptionKey: "game.chatNoir.settings.inspector.mind.description",
    svgOnly: true,
  },
  {
    key: "showCoords",
    labelKey: "game.chatNoir.settings.inspector.coords.label",
    descriptionKey: "game.chatNoir.settings.inspector.coords.description",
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
  const t = useT();
  const dimsKey = `${state.rows}x${state.cols}`;
  const isPresetBoard = state.rows === state.cols && GRID_PRESETS.includes(state.rows);
  const [prevDimsKey, setPrevDimsKey] = useState(dimsKey);
  const [sizeDraft, setSizeDraft] = useState(String(state.rows));
  const [customOpen, setCustomOpen] = useState(!isPresetBoard);
  if (dimsKey !== prevDimsKey) {
    setPrevDimsKey(dimsKey);
    setSizeDraft(String(state.rows));
    setCustomOpen(!isPresetBoard);
  }
  const activeStrategy = AI_STRATEGIES[state.difficulty];
  // Show the difficulty's fixed base wall count rather than the seed-dependent actual count:
  // on boards where the engine runs the canOptimalPlayerCatchCat tightening pass, extra walls
  // may be added on top of the target, so the count is displayed as a floor ("N+ walls").
  const wallCount = getTargetWallCount(state.rows, state.cols, state.difficulty);
  const mayAddWalls = mayAddExtraWalls(state.rows, state.cols);

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const size = clampGridSize(Number(sizeDraft) || state.rows);
    setSizeDraft(String(size));
    onSelectGridSize(size);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Difficulty + Algorithm Explanation */}
      <div>
        <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t("game.chatNoir.settings.difficultyHeading")}
        </h3>
        <div
          className="grid grid-cols-3 gap-1.5"
          role="group"
          aria-label={t("game.chatNoir.settings.difficultyGroupLabel")}
        >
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
              {t(strategy.labelKey)}
            </button>
          ))}
        </div>
        <div className="mt-2 rounded-xl border border-line bg-subtle p-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 font-semibold text-ink">
            <span>{t(activeStrategy.algorithmNameKey)}</span>
            <span
              className="shrink-0 font-mono text-[11px] font-normal text-ink-muted"
              title={mayAddWalls ? t("game.chatNoir.settings.wallCountTitle") : undefined}
            >
              {t("game.chatNoir.settings.wallCount", {
                count: `${wallCount}${mayAddWalls ? "+" : ""}`,
              })}
            </span>
          </div>
          <p className="mt-1 leading-relaxed text-ink-secondary">
            {t(activeStrategy.howItWorksKey)}
          </p>
        </div>
      </div>

      {/* Board Size */}
      <div className="border-t border-line pt-3">
        <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t("game.chatNoir.settings.boardSizeHeading")}
        </h3>
        <div
          className="grid grid-cols-3 gap-2"
          role="group"
          aria-label={t("game.chatNoir.settings.boardSizeGroupLabel")}
        >
          {GRID_PRESETS.map((size) => {
            const active = !customOpen && state.rows === size && state.cols === size;
            return (
              <button
                key={size}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCustomOpen(false);
                  onSelectGridSize(size);
                }}
                className={cn(
                  "min-h-9 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "border-brand bg-brand-soft text-brand-ink"
                    : "border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink",
                )}
              >
                {size}×{size}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={customOpen}
            onClick={() => setCustomOpen(true)}
            className={cn(
              "min-h-9 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors",
              customOpen
                ? "border-brand bg-brand-soft text-brand-ink"
                : "border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink",
            )}
          >
            {t("game.chatNoir.settings.custom")}
          </button>
        </div>

        {customOpen && (
          <form
            onSubmit={handleCustomSubmit}
            className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-subtle p-3"
          >
            <label className="flex flex-1 items-center justify-between gap-2 text-xs font-medium text-ink">
              {t("game.chatNoir.settings.sizeLabel")}
              <input
                type="number"
                inputMode="numeric"
                min={MIN_GRID_SIZE}
                max={MAX_GRID_SIZE}
                value={sizeDraft}
                onChange={(e) => setSizeDraft(e.target.value)}
                className="w-16 rounded-lg border border-line bg-surface px-2 py-1 text-center font-mono text-ink"
              />
            </label>
            <Button type="submit" variant="secondary" className="px-2.5 py-1 text-xs">
              {t("game.chatNoir.settings.apply")}
            </Button>
          </form>
        )}
      </div>

      {/* Animation */}
      <div className="border-t border-line pt-3">
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t("game.chatNoir.settings.animationHeading")}
        </h3>
        <GameSettingSwitch
          label={t("game.chatNoir.settings.generationAnimation.label")}
          description={t("game.chatNoir.settings.generationAnimation.description")}
          checked={config.showGenerationAnimation}
          onChange={(next) => onUpdateConfig({ showGenerationAnimation: next })}
        />
      </div>

      {/* Inspector */}
      <div className="border-t border-line pt-3">
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t("game.chatNoir.settings.inspectorHeading")}
        </h3>
        <div className="flex flex-col gap-1.5">
          {INSPECTOR_OPTIONS.filter((opt) => !opt.svgOnly || !useCanvas).map((opt) => (
            <GameSettingSwitch
              key={opt.key}
              label={t(opt.labelKey)}
              description={t(opt.descriptionKey)}
              checked={config[opt.key]}
              onChange={(next) => onUpdateConfig({ [opt.key]: next })}
            />
          ))}
        </div>
        {useCanvas && (
          <p className="mt-2 text-[11px] text-ink-muted">
            {t("game.chatNoir.settings.canvasNote")}
          </p>
        )}
      </div>

      <GameUiSettingsSection
        prefs={config}
        onUpdatePrefs={onUpdateConfig}
        gameOverChildren={
          <GameSettingSwitch
            label={t("game.chatNoir.settings.autoTrap.label")}
            description={t("game.chatNoir.settings.autoTrap.description")}
            checked={config.showAutoTrap}
            onChange={(next) => onUpdateConfig({ showAutoTrap: next })}
          />
        }
      >
        <GameSettingSwitch
          label={t("game.chatNoir.settings.editMode.label")}
          description={t("game.chatNoir.settings.editMode.description")}
          checked={config.showEditMode}
          onChange={(next) =>
            onUpdateConfig(
              next ? { showEditMode: true, showActionBar: true } : { showEditMode: false },
            )
          }
        />
      </GameUiSettingsSection>
    </div>
  );
}
