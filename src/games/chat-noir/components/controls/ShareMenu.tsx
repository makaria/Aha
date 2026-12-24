import { useRef } from "react";
import { Button } from "@/components";
import { usePopoverState } from "@/hooks/usePopoverState";
import { useShare, type ShareMode } from "@/hooks/useShare";
import { useT } from "@/i18n/react";

export interface ShareMenuProps {
  getShareText: (mode: ShareMode) => string;
}

function supportsNativeShare(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

/**
 * Share trigger: uses the native Web Share sheet directly when available (matching the
 * other games' ActionBar Share), falling back to a native `popover="auto"` copy menu
 * with CSS Anchor Positioning and native light-dismiss / Esc handling.
 */
export function ShareMenu({ getShareText }: ShareMenuProps) {
  const { popoverId, popoverRef, open: expanded } = usePopoverState();
  const t = useT();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const { copiedMode, share } = useShare<ShareMode>(getShareText, { preferNativeShare: true });

  const label = (
    <span className="inline-grid items-center justify-items-center">
      <span className="invisible col-start-1 row-start-1">{t("app.share.copied")}</span>
      <span className="col-start-1 row-start-1">
        {copiedMode ? t("app.share.copied") : t("app.share.share")}
      </span>
    </span>
  );

  if (supportsNativeShare()) {
    return (
      <Button
        variant="ghost"
        className="px-2.5 py-1.5 text-xs"
        onClick={() => void share("summary")}
      >
        {label}
      </Button>
    );
  }

  const handleSelect = (mode: ShareMode) => {
    void share(mode);
    popoverRef.current?.hidePopover?.();
    triggerRef.current?.focus();
  };

  return (
    <div className="relative">
      <Button
        ref={triggerRef}
        variant="ghost"
        className="px-2.5 py-1.5 text-xs"
        popoverTarget={popoverId}
        aria-expanded={expanded}
        aria-controls={popoverId}
      >
        {label}
      </Button>

      <div
        id={popoverId}
        ref={popoverRef}
        popover="auto"
        role="region"
        aria-label={t("game.chatNoir.share.menuLabel")}
        className="aha-popover aha-popover--above w-44"
      >
        <button
          type="button"
          onClick={() => handleSelect("link")}
          className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink hover:bg-subtle"
        >
          <span>{t("game.chatNoir.share.copyStepLink")}</span>
          {copiedMode === "link" && (
            <span aria-hidden="true" className="text-brand-ink">
              ✓
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => handleSelect("summary")}
          className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink hover:bg-subtle"
        >
          <span>{t("game.chatNoir.share.copyResultSummary")}</span>
          {copiedMode === "summary" && (
            <span aria-hidden="true" className="text-brand-ink">
              ✓
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
