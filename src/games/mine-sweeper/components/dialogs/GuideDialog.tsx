import { SheetDialog } from "@/components";

export interface GuideDialogProps {
  open: boolean;
  onClose: () => void;
}

export function GuideDialog({ open, onClose }: GuideDialogProps) {
  return (
    <SheetDialog
      open={open}
      title="Mine Sweeper Guide & CSP Solver"
      onClose={onClose}
      size="lg"
      mobileOnly={false}
    >
      <div className="flex flex-col gap-3 text-xs leading-relaxed text-ink-secondary">
        <section>
          <h3 className="font-semibold text-ink">Classic Rules & Fast Controls</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            <li>
              <strong>Safe First Click:</strong> Your opening click always clears a guaranteed safe
              3×3 zone.
            </li>
            <li>
              <strong>Flagging:</strong> Right-click (triggers instantly on mouse-down), long-press
              on touch, or switch the play bar to <strong>Flag</strong> mode (shortcut{" "}
              <kbd className="rounded bg-subtle px-1 font-mono">F</kbd>).
            </li>
            <li>
              <strong>Chording:</strong> Click a revealed number whose adjacent flags match its
              value (or use Left+Right / Middle-click) to reveal all remaining neighbors at once.
            </li>
          </ul>
        </section>

        <section>
          <h3 className="font-semibold text-ink">3-Stage CSP Tank Solver & No-Guess Mode</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            <li>
              <strong>1. Local Rules:</strong> Deduces trivial safe tiles and mines directly from
              individual clues.
            </li>
            <li>
              <strong>2. Subset Equations:</strong> Compares overlapping clue sets to solve coupled
              patterns like 1-2-1 and 1-2-2-1.
            </li>
            <li>
              <strong>3. Connected-Component Backtracking:</strong> Splits the frontier into
              independent components, couples them with the global remaining mine count, and
              computes exact mine probabilities (0%–100%).
            </li>
            <li>
              <strong>No-Guess Mode:</strong> Uses CSP-guided mine swapping so every board is
              verified logically solvable from your opening click.
            </li>
          </ul>
        </section>

        <section>
          <h3 className="font-semibold text-ink">Shortcuts</h3>
          <p className="mt-1">
            <kbd className="rounded bg-subtle px-1 font-mono">R</kbd> New board ·{" "}
            <kbd className="rounded bg-subtle px-1 font-mono">H</kbd> Hint ·{" "}
            <kbd className="rounded bg-subtle px-1 font-mono">F</kbd> Toggle Flag mode · Arrow keys
            + Space/Enter on the grid.
          </p>
        </section>
      </div>
    </SheetDialog>
  );
}
