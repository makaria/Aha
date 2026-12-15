import { AI_STRATEGY_LIST } from "../../engine";
import { SheetDialog } from "@/components";

export interface GuideDialogProps {
  open: boolean;
  onClose: () => void;
}

export function GuideDialog({ open, onClose }: GuideDialogProps) {
  return (
    <SheetDialog
      open={open}
      title="How to Play & Algorithms"
      onClose={onClose}
      size="lg"
      mobileOnly={false}
    >
      <div className="flex flex-col gap-4 text-xs leading-relaxed text-ink-secondary">
        <section className="rounded-xl border border-brand-line bg-brand-soft p-3 text-ink">
          <h3 className="font-bold text-brand-ink">Winning Strategy</h3>
          <p className="mt-1">
            Click any open hex to place a wall. Instead of chasing Neko directly, build a{" "}
            <strong>loose perimeter 2–3 hexes away</strong> using existing walls as anchors, then
            close the remaining gaps.
          </p>
        </section>

        <section>
          <h3 className="mb-2 font-bold tracking-wide text-ink-muted uppercase">
            How Each Cat AI Thinks
          </h3>
          <div className="flex flex-col gap-2">
            {AI_STRATEGY_LIST.map((s) => (
              <div key={s.id} className="rounded-xl border border-line bg-subtle p-2.5">
                <div className="font-semibold text-ink">
                  {s.label} — {s.algorithmName}
                </div>
                <p className="mt-0.5 text-ink-secondary">{s.howItWorks}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-line bg-subtle p-3">
          <h3 className="font-semibold text-ink">Inspector & Shortcuts</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            <li>
              Turn on <strong>What-If</strong> in Settings to preview Neko&apos;s immediate reply
              and escape paths while hovering any open hex.
            </li>
            <li>
              Turn on <strong>Cat&apos;s Mind</strong> to step through{" "}
              <code>1. Reverse BFS → 2. Score Neighbors → 3. Pick Move</code> for the current board.
            </li>
            <li>
              Use <strong>Hint</strong> (powered by adversarial lookahead &amp; Menger&apos;s
              Min-Cut) to highlight a critical blocking hex.
            </li>
            <li>
              Touch: <strong>Tap</strong> any open hex to place a wall, or{" "}
              <strong>press and hold</strong> to aim and preview before releasing.
            </li>
            <li>
              Keyboard: <strong>Arrow keys + Enter</strong> to place, <strong>U</strong> to Undo,{" "}
              <strong>R</strong> for New Game.
            </li>
          </ul>
        </section>
      </div>
    </SheetDialog>
  );
}
