import { useId, useRef } from "react";
import { Button } from "@/components";
import { useShare, type ShareMode } from "@/hooks/useShare";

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
  const popoverId = useId();
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const { copiedMode, share } = useShare<ShareMode>(getShareText, { preferNativeShare: true });

  const label = (
    <span className="inline-grid items-center justify-items-center">
      <span className="invisible col-start-1 row-start-1">Copied!</span>
      <span className="col-start-1 row-start-1">{copiedMode ? "Copied!" : "Share"}</span>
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
  };

  return (
    <div className="relative">
      <Button variant="ghost" className="px-2.5 py-1.5 text-xs" popoverTarget={popoverId}>
        {label}
      </Button>

      <div
        id={popoverId}
        ref={popoverRef}
        popover="auto"
        aria-label="Share options"
        className="aha-popover aha-popover--above w-44"
      >
        <button
          type="button"
          onClick={() => handleSelect("link")}
          className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink hover:bg-subtle"
        >
          <span>Copy Step Link</span>
          {copiedMode === "link" && <span className="text-brand-ink">✓</span>}
        </button>
        <button
          type="button"
          onClick={() => handleSelect("summary")}
          className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink hover:bg-subtle"
        >
          <span>Copy Result Summary</span>
          {copiedMode === "summary" && <span className="text-brand-ink">✓</span>}
        </button>
      </div>
    </div>
  );
}
