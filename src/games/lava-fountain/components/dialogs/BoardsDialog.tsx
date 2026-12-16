import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components";
import { cn } from "@/lib";
import { CAMPAIGN_LEVELS, type CampaignLevel, type SavedForgedBoard } from "../../engine";

export type BoardsDialogTab = "trials" | "forged";

export interface BoardsDialogProps {
  initialTab?: BoardsDialogTab;
  activeCampaignId: string | null;
  savedForgedBoards: readonly SavedForgedBoard[];
  storageAvailable: boolean;
  onPlayTrial: (campaignId: string) => void;
  onEditTrial: (level: CampaignLevel) => void;
  onPlaySaved: (saved: SavedForgedBoard) => void;
  onEditSaved: (saved: SavedForgedBoard) => void;
  onDeleteSaved: (id: string) => void;
  onStartFreshForge: () => void;
}

const TOPOLOGY_SHORT: Record<SavedForgedBoard["config"]["topology"], string> = {
  cross: "Cross",
  diagonal: "Diag",
  burst: "3×3",
};

export function BoardsDialog({
  initialTab = "trials",
  activeCampaignId,
  savedForgedBoards,
  storageAvailable,
  onPlayTrial,
  onEditTrial,
  onPlaySaved,
  onEditSaved,
  onDeleteSaved,
  onStartFreshForge,
}: BoardsDialogProps) {
  const [tab, setTab] = useState<BoardsDialogTab>(initialTab);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const baseId = useId();
  const trialsTabId = `${baseId}-trials-tab`;
  const forgedTabId = `${baseId}-forged-tab`;
  const panelId = `${baseId}-panel`;
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const deleteRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const previousConfirmIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (confirmDeleteId) {
      confirmRef.current?.focus();
    } else if (previousConfirmIdRef.current) {
      deleteRefs.current[previousConfirmIdRef.current]?.focus();
    }
    previousConfirmIdRef.current = confirmDeleteId;
  }, [confirmDeleteId]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const next: BoardsDialogTab = tab === "trials" ? "forged" : "trials";
      setTab(next);
      document.getElementById(next === "trials" ? trialsTabId : forgedTabId)?.focus();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const next: BoardsDialogTab = tab === "trials" ? "forged" : "trials";
      setTab(next);
      document.getElementById(next === "trials" ? trialsTabId : forgedTabId)?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      setTab("trials");
      document.getElementById(trialsTabId)?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      setTab("forged");
      document.getElementById(forgedTabId)?.focus();
    }
  };

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div
        role="tablist"
        aria-label="Board library"
        className="flex rounded-xl bg-subtle p-1"
        onKeyDown={handleTabKeyDown}
      >
        <button
          type="button"
          role="tab"
          id={trialsTabId}
          aria-selected={tab === "trials"}
          aria-controls={panelId}
          tabIndex={tab === "trials" ? 0 : -1}
          onClick={() => setTab("trials")}
          className={cn(
            "min-h-8 flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
            tab === "trials" ? "bg-surface text-ink shadow-xs" : "text-ink-muted hover:text-ink",
          )}
        >
          Shaman Trials ({CAMPAIGN_LEVELS.length})
        </button>
        <button
          type="button"
          role="tab"
          id={forgedTabId}
          aria-selected={tab === "forged"}
          aria-controls={panelId}
          tabIndex={tab === "forged" ? 0 : -1}
          onClick={() => setTab("forged")}
          className={cn(
            "min-h-8 flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
            tab === "forged" ? "bg-surface text-ink shadow-xs" : "text-ink-muted hover:text-ink",
          )}
        >
          Forged Boards ({savedForgedBoards.length})
        </button>
      </div>

      <div
        role="tabpanel"
        id={panelId}
        aria-labelledby={tab === "trials" ? trialsTabId : forgedTabId}
      >
        {tab === "trials" ? (
          <div
            role="region"
            aria-label="Shaman Trials list"
            tabIndex={0}
            className="flex max-h-[55dvh] flex-col gap-2 overflow-y-auto pr-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
            style={{ scrollbarGutter: "stable" }}
          >
            {CAMPAIGN_LEVELS.map((level) => {
              const active = activeCampaignId === level.id;
              return (
                <div
                  key={level.id}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5",
                    active
                      ? "border-brand bg-brand-soft text-brand-ink"
                      : "border-line bg-surface text-ink",
                  )}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{level.name}</div>
                    <div className="truncate text-[11px] text-ink-muted">{level.subtitle}</div>
                  </div>
                  <div className="flex h-8 shrink-0 items-center gap-1.5">
                    <Button
                      variant="secondary"
                      className="h-8 px-2.5 py-0 text-xs"
                      onClick={() => onEditTrial(level)}
                      aria-label={`Forge ${level.name}`}
                    >
                      Forge
                    </Button>
                    <Button
                      variant="primary"
                      className="h-8 px-2.5 py-0 text-xs"
                      onClick={() => onPlayTrial(level.id)}
                      aria-label={`Play ${level.name}`}
                    >
                      Play
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-ink-muted">
                {storageAvailable
                  ? "Saved custom boards stored locally in this browser."
                  : "Local storage unavailable in this context."}
              </span>
              <Button
                variant="secondary"
                className="h-8 shrink-0 px-2.5 py-0 text-xs"
                onClick={onStartFreshForge}
              >
                + New in Forge
              </Button>
            </div>

            {savedForgedBoards.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-subtle px-4 py-6 text-center text-xs text-ink-muted">
                No saved forged boards yet. Click <strong>Forge</strong> below the board (or{" "}
                <strong>Save</strong> during play, or <strong>Forge</strong> on any Shaman Trial) to
                sculpt and save custom boards.
              </div>
            ) : (
              <div
                role="region"
                aria-label="Saved forged boards list"
                tabIndex={0}
                className="flex max-h-[50dvh] flex-col gap-2 overflow-y-auto pr-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                style={{ scrollbarGutter: "stable" }}
              >
                {savedForgedBoards.map((item) => {
                  const isConfirming = confirmDeleteId === item.id;
                  const meta = `${item.config.rows}×${item.config.cols} · ${TOPOLOGY_SHORT[item.config.topology]}${item.config.wrap ? " · Wrap" : ""} · Par ${item.parMoves}`;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-ink">{item.name}</div>
                        <div className="truncate text-[11px] text-ink-muted">{meta}</div>
                      </div>
                      <div className="flex h-8 shrink-0 items-center gap-1.5">
                        {isConfirming ? (
                          <>
                            <span className="text-[11px] font-medium text-warn-ink">Delete?</span>
                            <Button
                              ref={confirmRef}
                              variant="secondary"
                              className="h-8 border-warn-line bg-warn-soft px-2 py-0 text-xs text-warn-ink"
                              onClick={() => {
                                previousConfirmIdRef.current = null;
                                setConfirmDeleteId(null);
                                onDeleteSaved(item.id);
                              }}
                            >
                              Confirm
                            </Button>
                            <Button
                              ref={cancelRef}
                              variant="ghost"
                              className="h-8 px-2 py-0 text-xs"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              variant="secondary"
                              className="h-8 px-2.5 py-0 text-xs"
                              onClick={() => onEditSaved(item)}
                              aria-label={`Forge ${item.name}`}
                            >
                              Forge
                            </Button>
                            <Button
                              variant="primary"
                              className="h-8 px-2.5 py-0 text-xs"
                              onClick={() => onPlaySaved(item)}
                              aria-label={`Play ${item.name}`}
                            >
                              Play
                            </Button>
                            <Button
                              ref={(el) => {
                                deleteRefs.current[item.id] = el;
                              }}
                              variant="ghost"
                              className="h-8 px-2 py-0 text-xs text-ink-muted hover:text-warn-ink"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label={`Delete ${item.name}`}
                            >
                              Delete
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
