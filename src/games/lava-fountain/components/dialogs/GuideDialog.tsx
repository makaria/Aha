export function GuideDialog() {
  return (
    <div className="flex flex-col gap-4 text-sm leading-relaxed text-ink-secondary">
      <section>
        <h3 className="font-semibold text-ink">Objective</h3>
        <p className="mt-1">
          Every totem on the board is either a burning{" "}
          <strong className="text-brand-ink">Fire Totem</strong> or a calmed{" "}
          <strong className="text-(--lf-water-counter-ink)">Water Totem</strong>. Pressing any totem
          toggles itself and its linked neighbors. Calm every Fire Totem into Water to win!
        </p>
      </section>

      <section>
        <h3 className="font-semibold text-ink">Two Golden Rules</h3>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
          <li>
            <strong>Order doesn&apos;t matter:</strong> Pressing A then B gives the exact same board
            as B then A. You can never lock yourself out.
          </li>
          <li>
            <strong>Neighbourhoods in words:</strong> on a <strong>Cross (+)</strong> board a press
            toggles the totem itself plus the totems directly above, below, left and right.{" "}
            <strong>Diagonal (×)</strong> toggles the totem itself plus its four diagonal corners.{" "}
            <strong>Burst (3×3)</strong> toggles the totem itself plus all eight surrounding totems.
            With <strong>Wrap-Around</strong> enabled, a row or column that goes past an edge
            continues on the opposite edge.
          </li>
          <li>
            <strong>Pressing twice cancels out:</strong> Every clean solution presses each totem 0
            or 1 times. Enable <strong>Show Click Parity Dots</strong> in Settings to spot and
            cancel redundant clicks.
          </li>
        </ul>
      </section>

      <section>
        <h3 className="font-semibold text-ink">Human Strategies</h3>
        <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-xs">
          <li>
            <strong>Footprints &amp; Symmetry:</strong> Look for dense clusters (such as 4 of 5 lit
            in a <code className="rounded bg-subtle px-1 font-mono">+</code>) to clear multiple
            totems in one tap. On symmetric boards (like <em>Molten Core</em> or{" "}
            <em>Draenor Spire</em>), mirror your moves to cut decisions by 4×–8×.
          </li>
          <li>
            <strong>Diagonal (×) Checkerboard Split:</strong> Light and dark checkerboard squares
            never interact on flat (or even Wrap) boards — solve one color completely, then the
            other.
          </li>
          <li>
            <strong>Classic 5×5 &ldquo;Chase the Lights&rdquo;:</strong> Press directly below each
            Fire Totem row by row down to the bottom row, then apply a 5×5 top-row seed (for
            example, bottom <code className="rounded bg-subtle px-1 font-mono">●●●..</code> &rarr;
            press top <code className="rounded bg-subtle px-1 font-mono">.●...</code>, or bottom{" "}
            <code className="rounded bg-subtle px-1 font-mono">..●●●</code> &rarr; press top{" "}
            <code className="rounded bg-subtle px-1 font-mono">...●.</code>) and chase down once
            more. On arbitrary 8×8+ boards, clear local footprints with Parity Dots and use{" "}
            <strong>Hint</strong> when sparse lights remain.
          </li>
        </ul>
      </section>

      <section>
        <h3 className="font-semibold text-ink">Shortcuts &amp; Tools</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
          <li>
            <strong>H</strong>: Cycle Optimal GF(2) Hint &nbsp;·&nbsp; <strong>R</strong>: Retry
            &nbsp;·&nbsp; <strong>N</strong>: New Game &nbsp;·&nbsp; <strong>D</strong>: Describe
            board &nbsp;·&nbsp; <strong>J</strong>: Jump to recommended totem
          </li>
          <li>
            <strong>Forge &amp; Save / Boards</strong>: Click <strong>Forge</strong> or{" "}
            <strong>Save</strong> anytime during play to sculpt or bookmark boards, and open{" "}
            <strong>Boards</strong> to browse Shaman Trials and Saved Forged Boards.
          </li>
        </ul>
      </section>

      <section>
        <h3 className="font-semibold text-ink">Screen Reader &amp; Keyboard Play</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
          <li>
            Rows are numbered top to bottom and columns left to right, starting at 1. Every totem is
            announced as either &ldquo;Fire Totem (lit)&rdquo; or &ldquo;Water Totem
            (extinguished)&rdquo; with its row and column.
          </li>
          <li>
            Use the arrow keys to move between totems (edges wrap when Wrap-Around is on, otherwise
            the cursor stops at the edge), Home/End for the start and end of a row, Page Up/Page
            Down to jump five rows, and Enter or Space to press the focused totem.
          </li>
          <li>
            After each press you hear which totems changed, their new fire or water state, and how
            many Fire totems remain. Press D to hear the whole board row by row, and J to show and
            jump to a recommended totem.
          </li>
          <li>
            Hints, parity dots, and footprint previews are optional assistance and are off by
            default; the puzzle can be solved from the fire and water states alone using the rules
            above.
          </li>
        </ul>
      </section>
    </div>
  );
}
