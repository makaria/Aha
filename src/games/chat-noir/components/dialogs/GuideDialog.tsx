import { AI_STRATEGY_LIST } from "../../engine";

export function GuideDialog() {
  return (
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
            Turn on <strong>What-If</strong> in Settings to preview Neko&apos;s immediate reply and
            escape paths while hovering any open hex.
          </li>
          <li>
            Turn on <strong>Cat&apos;s Mind</strong> to step through{" "}
            <code>1. Reverse BFS → 2. Score Neighbors → 3. Pick Move</code> for the current board.
          </li>
          <li>
            Use <strong>Hint</strong> (powered by adversarial lookahead &amp; Menger&apos;s Min-Cut)
            to highlight a critical blocking hex.
          </li>
          <li>
            Touch: <strong>Tap</strong> any open hex to place a wall, or{" "}
            <strong>press and hold</strong> to aim and preview before releasing.
          </li>
          <li>
            Keyboard: <strong>Arrow keys + Enter</strong> to place, <strong>U</strong> to Undo,{" "}
            <strong>R</strong> for New Game, <strong>D</strong> to describe the board,{" "}
            <strong>J</strong> to jump to Neko, <strong>K</strong> to jump to the hint.
          </li>
        </ul>
      </section>

      <section>
        <h3 className="font-semibold text-ink">Screen Reader &amp; Keyboard Play</h3>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>
            Rows are numbered top to bottom and columns left to right from 1. Odd rows are shifted
            half a hex to the right, so each hex has up to six neighbours: left and right in the
            same row, two on the row above, and two on the row below.
          </li>
          <li>
            Every hex is announced with its row, column, and state: &ldquo;open, 4 steps from
            edge&rdquo; for an empty hex, &ldquo;blocked wall&rdquo; for a wall, or &ldquo;Black
            Cat&rdquo; for Neko. The steps-from-edge number is the distance Neko needs to escape, so
            0 means Neko is on the edge and about to escape.
          </li>
          <li>
            Use arrow keys to move, Home/End for row ends, Page Up/Page Down to jump five rows, and
            Enter or Space to place a wall. Each move announces where the wall went, which direction
            Neko hopped, and Neko&apos;s new distance from the edge.
          </li>
          <li>
            Hint, What-If, and Cat&apos;s Mind are optional assistance and are off by default; the
            game is fully playable from cell states and coordinates alone.
          </li>
        </ul>
      </section>
    </div>
  );
}
