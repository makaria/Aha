import type { GridPreset, LavaFountainPreferences, Topology } from "../../engine";

export interface SettingsPanelProps {
  prefs: LavaFountainPreferences;
  onSelectPreset: (preset: GridPreset, customRows?: number, customCols?: number) => void;
  onSelectTopology: (topology: Topology, wrap: boolean) => void;
  onTogglePref: (patch: Partial<LavaFountainPreferences>) => void;
}

const PRESETS: ReadonlyArray<{ id: GridPreset; label: string }> = [
  { id: "3x3", label: "3×3" },
  { id: "4x4", label: "4×4" },
  { id: "5x5", label: "5×5 Classic" },
  { id: "6x6", label: "6×6" },
  { id: "7x7", label: "7×7" },
  { id: "custom", label: "Custom" },
];

const TOPOLOGIES: ReadonlyArray<{ id: Topology; label: string; desc: string }> = [
  { id: "cross", label: "Cross (+)", desc: "Center + 4 orthogonal" },
  { id: "diagonal", label: "Diagonal (×)", desc: "Center + 4 corners" },
  { id: "burst", label: "Burst (3×3)", desc: "Center + all 8 neighbors" },
];

export function SettingsPanel({
  prefs,
  onSelectPreset,
  onSelectTopology,
  onTogglePref,
}: SettingsPanelProps) {
  return (
    <div className="flex flex-col gap-5 text-sm">
      {/* Grid Size */}
      <section>
        <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">Board Size</h3>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {PRESETS.map((p) => {
            const active = prefs.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPreset(p.id, prefs.customRows, prefs.customCols)}
                className={`min-h-9 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-brand bg-brand-soft text-brand-ink"
                    : "border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {prefs.preset === "custom" && (
          <div className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-subtle p-3">
            <label className="flex flex-1 items-center justify-between gap-2 text-xs font-medium text-ink">
              Rows
              <input
                type="number"
                min={2}
                max={16}
                value={prefs.customRows}
                onChange={(e) => {
                  const val = Math.max(2, Math.min(16, Number(e.target.value) || 2));
                  onSelectPreset("custom", val, prefs.customCols);
                }}
                className="w-16 rounded-lg border border-line bg-surface px-2 py-1 text-center font-mono text-ink"
              />
            </label>
            <label className="flex flex-1 items-center justify-between gap-2 text-xs font-medium text-ink">
              Cols
              <input
                type="number"
                min={2}
                max={16}
                value={prefs.customCols}
                onChange={(e) => {
                  const val = Math.max(2, Math.min(16, Number(e.target.value) || 2));
                  onSelectPreset("custom", prefs.customRows, val);
                }}
                className="w-16 rounded-lg border border-line bg-surface px-2 py-1 text-center font-mono text-ink"
              />
            </label>
          </div>
        )}
      </section>

      {/* Topology */}
      <section>
        <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Totem Topology
        </h3>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {TOPOLOGIES.map((t) => {
            const active = prefs.topology === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTopology(t.id, prefs.wrap)}
                className={`flex cursor-pointer flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors ${
                  active
                    ? "border-brand bg-brand-soft text-brand-ink"
                    : "border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink"
                }`}
              >
                <span className="text-xs font-semibold">{t.label}</span>
                <span className="text-[11px] opacity-80">{t.desc}</span>
              </button>
            );
          })}
        </div>

        <label className="mt-3 flex cursor-pointer items-center justify-between rounded-xl border border-line bg-surface px-3.5 py-2.5">
          <div>
            <div className="text-xs font-semibold text-ink">Toroidal Wrap-Around</div>
            <div className="text-[11px] text-ink-muted">
              Edges wrap to the opposite side of the board
            </div>
          </div>
          <input
            type="checkbox"
            checked={prefs.wrap}
            onChange={(e) => onSelectTopology(prefs.topology, e.target.checked)}
            className="size-4 accent-brand"
          />
        </label>
      </section>

      {/* Inspector & Helpers */}
      <section>
        <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Shamanic Aids
        </h3>
        <div className="mt-2 flex flex-col gap-2">
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-surface px-3.5 py-2.5">
            <div>
              <div className="text-xs font-semibold text-ink">Totem Mind (GF(2) Inspector)</div>
              <div className="text-[11px] text-ink-muted">
                Show matrix rank, nullity &amp; optimal GF(2) moves
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.showTotemMind}
              onChange={(e) => onTogglePref({ showTotemMind: e.target.checked })}
              className="size-4 accent-brand"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-surface px-3.5 py-2.5">
            <div>
              <div className="text-xs font-semibold text-ink">Hover Footprint Preview</div>
              <div className="text-[11px] text-ink-muted">
                Highlight linked neighbor totems on hover
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.showHoverFootprint}
              onChange={(e) => onTogglePref({ showHoverFootprint: e.target.checked })}
              className="size-4 accent-brand"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-surface px-3.5 py-2.5">
            <div>
              <div className="text-xs font-semibold text-ink">Show Click Parity Dots</div>
              <div className="text-[11px] text-ink-muted">
                Mark totems pressed an odd number of times
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.showClickParity}
              onChange={(e) => onTogglePref({ showClickParity: e.target.checked })}
              className="size-4 accent-brand"
            />
          </label>
        </div>
      </section>
    </div>
  );
}
