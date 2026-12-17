import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import {
  CAMPAIGN_LEVELS,
  savedForgedBoardDisplayName,
  type CampaignLevel,
  type SavedForgedBoard,
} from "../../engine";

export type BoardsDialogTab = "trials" | "forged";

export interface BoardsDialogProps {
  initialTab?: BoardsDialogTab;
  activeCampaignId: string | null;
  savedForgedBoards: readonly SavedForgedBoard[];
  storageAvailable: boolean;
  onPlayTrial: (campaignId: string) => void;
  onEditTrial: (level: CampaignLevel) => void;
  onPlaySaved: (saved: SavedForgedBoard) => void;
  onEditSaved: (saved: SavedForgedBoard, displayName: string) => void;
  onDeleteSaved: (id: string) => void;
  onStartFreshForge: () => void;
}

type TopologyShortKey =
  | "game.lavaFountain.topologyShort.cross"
  | "game.lavaFountain.topologyShort.diagonal"
  | "game.lavaFountain.topologyShort.burst";

const TOPOLOGY_SHORT_KEY: Record<SavedForgedBoard["config"]["topology"], TopologyShortKey> = {
  cross: "game.lavaFountain.topologyShort.cross",
  diagonal: "game.lavaFountain.topologyShort.diagonal",
  burst: "game.lavaFountain.topologyShort.burst",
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
  const t = useT();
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
        aria-label={t("game.lavaFountain.boards.libraryLabel")}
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
          {t("game.lavaFountain.boards.trialsTab", { count: CAMPAIGN_LEVELS.length })}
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
          {t("game.lavaFountain.boards.forgedTab", { count: savedForgedBoards.length })}
        </button>
      </div>

      <div
        role="tabpanel"
        id={panelId}
        aria-labelledby={tab === "trials" ? trialsTabId : forgedTabId}
        className="h-[55dvh] min-h-0"
      >
        {tab === "trials" ? (
          <div
            role="region"
            aria-label={t("game.lavaFountain.boards.trialsListLabel")}
            tabIndex={0}
            className="flex h-full flex-col gap-2 overflow-y-auto pr-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
            style={{ scrollbarGutter: "stable" }}
          >
            {CAMPAIGN_LEVELS.map((level) => {
              const active = activeCampaignId === level.id;
              const levelName = t(level.nameKey);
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
                    <div className="truncate text-xs font-semibold">{levelName}</div>
                    <div className="truncate text-[11px] text-ink-muted">
                      {t(level.subtitleKey)}
                    </div>
                  </div>
                  <div className="flex h-8 shrink-0 items-center gap-1.5">
                    <Button
                      variant="secondary"
                      className="h-8 px-2.5 py-0 text-xs"
                      onClick={() => onEditTrial(level)}
                      aria-label={t("game.lavaFountain.boards.forgeNamed", { name: levelName })}
                    >
                      {t("game.lavaFountain.action.forge")}
                    </Button>
                    <Button
                      variant="primary"
                      className="h-8 px-2.5 py-0 text-xs"
                      onClick={() => onPlayTrial(level.id)}
                      aria-label={t("game.lavaFountain.boards.playNamed", { name: levelName })}
                    >
                      {t("game.lavaFountain.action.play")}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex h-full min-h-0 flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-ink-muted">
                {storageAvailable
                  ? t("game.lavaFountain.boards.savedNote")
                  : t("game.lavaFountain.boards.unavailableNote")}
              </span>
              <Button
                variant="secondary"
                className="h-8 shrink-0 px-2.5 py-0 text-xs"
                onClick={onStartFreshForge}
              >
                {t("game.lavaFountain.boards.newInForge")}
              </Button>
            </div>

            {savedForgedBoards.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-subtle px-4 py-6 text-center text-xs text-ink-muted">
                {t("game.lavaFountain.boards.emptyLead")}{" "}
                <strong>{t("game.lavaFountain.boards.emptyForgeWord")}</strong>{" "}
                {t("game.lavaFountain.boards.emptyMid1")}{" "}
                <strong>{t("game.lavaFountain.boards.emptySaveWord")}</strong>{" "}
                {t("game.lavaFountain.boards.emptyMid2")}{" "}
                <strong>{t("game.lavaFountain.boards.emptyForgeWord")}</strong>{" "}
                {t("game.lavaFountain.boards.emptyTail")}
              </div>
            ) : (
              <div
                role="region"
                aria-label={t("game.lavaFountain.boards.forgedListLabel")}
                tabIndex={0}
                className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                style={{ scrollbarGutter: "stable" }}
              >
                {savedForgedBoards.map((item, index) => {
                  const isConfirming = confirmDeleteId === item.id;
                  const displayName = savedForgedBoardDisplayName(item, index, t);
                  const dims = `${item.config.rows}×${item.config.cols}`;
                  const topo = t(TOPOLOGY_SHORT_KEY[item.config.topology]);
                  const meta = item.config.wrap
                    ? t("game.lavaFountain.boards.itemMetaWrap", {
                        dims,
                        topo,
                        wrap: t("game.lavaFountain.topology.wrapWord"),
                        par: item.parMoves,
                      })
                    : t("game.lavaFountain.boards.itemMeta", {
                        dims,
                        topo,
                        par: item.parMoves,
                      });
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-ink">
                          {index + 1}. {displayName}
                        </div>
                        <div className="truncate text-[11px] text-ink-muted">{meta}</div>
                      </div>
                      <div className="flex h-8 shrink-0 items-center gap-1.5">
                        {isConfirming ? (
                          <>
                            <span className="text-[11px] font-medium text-warn-ink">
                              {t("game.lavaFountain.boards.deletePrompt")}
                            </span>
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
                              {t("game.lavaFountain.boards.confirm")}
                            </Button>
                            <Button
                              ref={cancelRef}
                              variant="ghost"
                              className="h-8 px-2 py-0 text-xs"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              {t("game.lavaFountain.boards.cancel")}
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              variant="secondary"
                              className="h-8 px-2.5 py-0 text-xs"
                              onClick={() => onEditSaved(item, displayName)}
                              aria-label={t("game.lavaFountain.boards.forgeNamed", {
                                name: displayName,
                              })}
                            >
                              {t("game.lavaFountain.action.forge")}
                            </Button>
                            <Button
                              variant="primary"
                              className="h-8 px-2.5 py-0 text-xs"
                              onClick={() => onPlaySaved(item)}
                              aria-label={t("game.lavaFountain.boards.playNamed", {
                                name: displayName,
                              })}
                            >
                              {t("game.lavaFountain.action.play")}
                            </Button>
                            <Button
                              ref={(el) => {
                                deleteRefs.current[item.id] = el;
                              }}
                              variant="ghost"
                              className="h-8 px-2 py-0 text-xs text-ink-muted hover:text-warn-ink"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label={t("game.lavaFountain.boards.deleteNamed", {
                                name: displayName,
                              })}
                            >
                              {t("game.lavaFountain.boards.delete")}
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
