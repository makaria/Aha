import { useState, type FormEvent } from "react";
import { Button, GameSettingSwitch, GameUiSettingsSection } from "@/components";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import type {
  GridPreset,
  LavaFountainPreferences,
  LavaFountainState,
  Topology,
} from "../../engine";

export interface SettingsPanelProps {
  state: LavaFountainState;
  prefs: LavaFountainPreferences;
  onSelectPreset: (preset: GridPreset, customRows?: number, customCols?: number) => void;
  onSelectTopology: (topology: Topology, wrap: boolean) => void;
  onTogglePref: (patch: Partial<LavaFountainPreferences>) => void;
}

type PresetLabelKey =
  | "game.lavaFountain.settings.preset.3x3"
  | "game.lavaFountain.settings.preset.4x4"
  | "game.lavaFountain.settings.preset.5x5"
  | "game.lavaFountain.settings.preset.6x6"
  | "game.lavaFountain.settings.preset.7x7"
  | "game.lavaFountain.settings.preset.custom";

const PRESETS: ReadonlyArray<{ id: GridPreset; labelKey: PresetLabelKey }> = [
  { id: "3x3", labelKey: "game.lavaFountain.settings.preset.3x3" },
  { id: "4x4", labelKey: "game.lavaFountain.settings.preset.4x4" },
  { id: "5x5", labelKey: "game.lavaFountain.settings.preset.5x5" },
  { id: "6x6", labelKey: "game.lavaFountain.settings.preset.6x6" },
  { id: "7x7", labelKey: "game.lavaFountain.settings.preset.7x7" },
  { id: "custom", labelKey: "game.lavaFountain.settings.preset.custom" },
];

type TopologyCopyKey =
  | "game.lavaFountain.settings.topology.cross.label"
  | "game.lavaFountain.settings.topology.cross.description"
  | "game.lavaFountain.settings.topology.diagonal.label"
  | "game.lavaFountain.settings.topology.diagonal.description"
  | "game.lavaFountain.settings.topology.burst.label"
  | "game.lavaFountain.settings.topology.burst.description";

const TOPOLOGIES: ReadonlyArray<{
  id: Topology;
  labelKey: TopologyCopyKey;
  descriptionKey: TopologyCopyKey;
}> = [
  {
    id: "cross",
    labelKey: "game.lavaFountain.settings.topology.cross.label",
    descriptionKey: "game.lavaFountain.settings.topology.cross.description",
  },
  {
    id: "diagonal",
    labelKey: "game.lavaFountain.settings.topology.diagonal.label",
    descriptionKey: "game.lavaFountain.settings.topology.diagonal.description",
  },
  {
    id: "burst",
    labelKey: "game.lavaFountain.settings.topology.burst.label",
    descriptionKey: "game.lavaFountain.settings.topology.burst.description",
  },
];

export function SettingsPanel({
  state,
  prefs,
  onSelectPreset,
  onSelectTopology,
  onTogglePref,
}: SettingsPanelProps) {
  const t = useT();
  const activePreset = state.preset;
  const activeRows = state.config.rows;
  const activeCols = state.config.cols;
  const activeTopology = state.config.topology;
  const activeWrap = state.config.wrap;

  const dimsKey = `${activeRows}x${activeCols}`;
  const [prevDimsKey, setPrevDimsKey] = useState(dimsKey);
  const [rowsDraft, setRowsDraft] = useState(String(activeRows));
  const [colsDraft, setColsDraft] = useState(String(activeCols));

  if (dimsKey !== prevDimsKey) {
    setPrevDimsKey(dimsKey);
    setRowsDraft(String(activeRows));
    setColsDraft(String(activeCols));
  }

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const r = Math.max(2, Math.min(16, Math.trunc(Number(rowsDraft)) || activeRows));
    const c = Math.max(2, Math.min(16, Math.trunc(Number(colsDraft)) || activeCols));
    setRowsDraft(String(r));
    setColsDraft(String(c));
    onSelectPreset("custom", r, c);
  };

  return (
    <div className="flex flex-col gap-5 text-sm">
      {/* Grid Size */}
      <section>
        <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t("game.lavaFountain.settings.boardSizeHeading")}
        </h3>
        <div
          className="mt-2 grid grid-cols-3 gap-2"
          role="group"
          aria-label={t("game.lavaFountain.settings.boardSizeGroupLabel")}
        >
          {PRESETS.map((p) => {
            const active = activePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectPreset(p.id, activeRows, activeCols)}
                className={cn(
                  "min-h-9 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                  active
                    ? "border-brand bg-brand-soft text-brand-ink"
                    : "border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink",
                )}
              >
                {t(p.labelKey)}
              </button>
            );
          })}
        </div>

        {activePreset === "custom" && (
          <form
            onSubmit={handleCustomSubmit}
            className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-subtle p-3"
          >
            <label className="flex flex-1 items-center justify-between gap-2 text-xs font-medium text-ink">
              {t("game.lavaFountain.settings.rowsLabel")}
              <input
                type="number"
                inputMode="numeric"
                min={2}
                max={16}
                value={rowsDraft}
                onChange={(e) => setRowsDraft(e.target.value)}
                className="w-16 rounded-lg border border-line bg-surface px-2 py-1 text-center font-mono text-ink"
              />
            </label>
            <label className="flex flex-1 items-center justify-between gap-2 text-xs font-medium text-ink">
              {t("game.lavaFountain.settings.colsLabel")}
              <input
                type="number"
                inputMode="numeric"
                min={2}
                max={16}
                value={colsDraft}
                onChange={(e) => setColsDraft(e.target.value)}
                className="w-16 rounded-lg border border-line bg-surface px-2 py-1 text-center font-mono text-ink"
              />
            </label>
            <Button type="submit" variant="secondary" className="px-2.5 py-1 text-xs">
              {t("game.lavaFountain.settings.apply")}
            </Button>
          </form>
        )}
      </section>

      {/* Topology */}
      <section>
        <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t("game.lavaFountain.settings.topologyHeading")}
        </h3>
        <div
          className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3"
          role="group"
          aria-label={t("game.lavaFountain.settings.topologyGroupLabel")}
        >
          {TOPOLOGIES.map((topo) => {
            const active = activeTopology === topo.id;
            return (
              <button
                key={topo.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectTopology(topo.id, activeWrap)}
                className={cn(
                  "flex cursor-pointer flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                  active
                    ? "border-brand bg-brand-soft text-brand-ink"
                    : "border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink",
                )}
              >
                <span className="text-xs font-semibold">{t(topo.labelKey)}</span>
                <span className="text-[11px] opacity-80">{t(topo.descriptionKey)}</span>
              </button>
            );
          })}
        </div>

        <GameSettingSwitch
          className="mt-3"
          label={t("game.lavaFountain.settings.wrapTitle")}
          description={t("game.lavaFountain.settings.wrapDescription")}
          checked={activeWrap}
          onChange={(next) => onSelectTopology(activeTopology, next)}
        />
      </section>

      {/* Inspector & Helpers */}
      <section>
        <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t("game.lavaFountain.settings.aidsHeading")}
        </h3>
        <div className="mt-2 flex flex-col gap-2">
          <GameSettingSwitch
            label={t("game.lavaFountain.settings.totemMindTitle")}
            description={t("game.lavaFountain.settings.totemMindDescription")}
            checked={prefs.showTotemMind}
            onChange={(next) => onTogglePref({ showTotemMind: next })}
          />
          <GameSettingSwitch
            label={t("game.lavaFountain.settings.hoverFootprintTitle")}
            description={t("game.lavaFountain.settings.hoverFootprintDescription")}
            checked={prefs.showHoverFootprint}
            onChange={(next) => onTogglePref({ showHoverFootprint: next })}
          />
          <GameSettingSwitch
            label={t("game.lavaFountain.settings.clickParityTitle")}
            description={t("game.lavaFountain.settings.clickParityDescription")}
            checked={prefs.showClickParity}
            onChange={(next) => onTogglePref({ showClickParity: next })}
          />
        </div>
      </section>

      <GameUiSettingsSection prefs={prefs} onUpdatePrefs={onTogglePref} />
    </div>
  );
}
