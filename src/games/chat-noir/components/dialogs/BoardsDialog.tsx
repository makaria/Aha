import { Button } from "@/components";
import { useInlineDeleteConfirm } from "@/hooks/useInlineDeleteConfirm";
import { useT } from "@/i18n/react";
import { savedCustomBoardDisplayName, type Difficulty, type SavedCustomBoard } from "../../engine";

export interface BoardsDialogProps {
  savedBoards: readonly SavedCustomBoard[];
  storageAvailable: boolean;
  onPlaySaved: (saved: SavedCustomBoard) => void;
  onEditSaved: (saved: SavedCustomBoard, displayName: string) => void;
  onDeleteSaved: (id: string) => void;
  onStartFreshForge: () => void;
}

type DifficultyKey =
  | "game.chatNoir.difficulty.easy"
  | "game.chatNoir.difficulty.normal"
  | "game.chatNoir.difficulty.hard";

const DIFFICULTY_KEY: Record<Difficulty, DifficultyKey> = {
  easy: "game.chatNoir.difficulty.easy",
  normal: "game.chatNoir.difficulty.normal",
  hard: "game.chatNoir.difficulty.hard",
};

/** Saved custom boards library dialog (mirrors Lava Fountain's BoardsDialog). */
export function BoardsDialog({
  savedBoards,
  storageAvailable,
  onPlaySaved,
  onEditSaved,
  onDeleteSaved,
  onStartFreshForge,
}: BoardsDialogProps) {
  const t = useT();
  const { confirmDeleteId, setConfirmDeleteId, confirmRef, clearAfterDelete, setTriggerRef } =
    useInlineDeleteConfirm<string>();

  return (
    <div className="flex h-[55dvh] min-h-0 flex-col gap-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-ink-muted">
          {storageAvailable
            ? t("game.chatNoir.boards.savedNote")
            : t("game.chatNoir.boards.unavailableNote")}
        </span>
        <Button
          variant="secondary"
          className="h-8 shrink-0 px-2.5 py-0 text-xs"
          onClick={onStartFreshForge}
        >
          {t("game.chatNoir.boards.newInForge")}
        </Button>
      </div>

      {savedBoards.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-subtle px-4 py-6 text-center text-xs text-ink-muted">
          {t("game.chatNoir.boards.emptyLead")}{" "}
          <strong>{t("game.chatNoir.boards.emptyEditWord")}</strong>{" "}
          {t("game.chatNoir.boards.emptyMid")}{" "}
          <strong>{t("game.chatNoir.boards.emptySaveWord")}</strong>{" "}
          {t("game.chatNoir.boards.emptyTail")}
        </div>
      ) : (
        <div
          role="region"
          aria-label={t("game.chatNoir.boards.listLabel")}
          tabIndex={0}
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
          style={{ scrollbarGutter: "stable" }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && confirmDeleteId !== null) {
              e.preventDefault();
              e.stopPropagation();
              setConfirmDeleteId(null);
            }
          }}
        >
          {savedBoards.map((item, index) => {
            const isConfirming = confirmDeleteId === item.id;
            const displayName = savedCustomBoardDisplayName(item, index, t);
            const meta = t("game.chatNoir.boards.itemMeta", {
              dims: `${item.rows}×${item.cols}`,
              difficulty: t(DIFFICULTY_KEY[item.difficulty]),
              walls: item.wallCount,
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
                        {t("game.chatNoir.boards.deletePrompt")}
                      </span>
                      <Button
                        ref={confirmRef}
                        variant="secondary"
                        className="h-8 border-warn-line bg-warn-soft px-2 py-0 text-xs text-warn-ink"
                        onClick={() => {
                          clearAfterDelete();
                          onDeleteSaved(item.id);
                        }}
                      >
                        {t("game.chatNoir.boards.confirm")}
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-8 px-2 py-0 text-xs"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        {t("game.chatNoir.boards.cancel")}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="secondary"
                        className="h-8 px-2.5 py-0 text-xs"
                        onClick={() => onEditSaved(item, displayName)}
                        aria-label={t("game.chatNoir.boards.editNamed", { name: displayName })}
                      >
                        {t("game.chatNoir.action.edit")}
                      </Button>
                      <Button
                        variant="primary"
                        className="h-8 px-2.5 py-0 text-xs"
                        onClick={() => onPlaySaved(item)}
                        aria-label={t("game.chatNoir.boards.playNamed", { name: displayName })}
                      >
                        {t("game.chatNoir.action.play")}
                      </Button>
                      <Button
                        ref={setTriggerRef(item.id)}
                        variant="ghost"
                        className="h-8 px-2 py-0 text-xs text-ink-muted hover:text-warn-ink"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={t("game.chatNoir.boards.deleteNamed", { name: displayName })}
                      >
                        {t("game.chatNoir.boards.delete")}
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
  );
}
