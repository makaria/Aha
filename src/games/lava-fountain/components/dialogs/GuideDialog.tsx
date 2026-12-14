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
            <strong>Pressing twice cancels out:</strong> Every clean solution presses each totem 0
            or 1 times. Enable <strong>Show Click Parity Dots</strong> in Settings to spot and undo
            redundant clicks.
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
            <strong>Z / Y</strong>: Undo / Redo &nbsp;·&nbsp; <strong>H</strong>: Cycle Optimal
            GF(2) Hint &nbsp;·&nbsp; <strong>R</strong>: Retry &nbsp;·&nbsp; <strong>N</strong>: New
            Game
          </li>
          <li>
            <strong>Forge &amp; Save / Boards</strong>: Click <strong>Forge</strong> or{" "}
            <strong>Save</strong> anytime during play to sculpt or bookmark boards, and open{" "}
            <strong>Boards</strong> to browse Shaman Trials and Saved Forged Boards.
          </li>
        </ul>
      </section>
    </div>
  );
}
