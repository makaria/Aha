import { useT } from "@/i18n/react";

export function GuideDialog() {
  const t = useT();
  return (
    <div className="flex flex-col gap-3 text-xs leading-relaxed text-ink-secondary">
      <section>
        <h3 className="font-semibold text-ink">{t("game.mineSweeper.guide.rulesHeading")}</h3>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>
            <strong>{t("game.mineSweeper.guide.safeFirstClick.label")}</strong>{" "}
            {t("game.mineSweeper.guide.safeFirstClick.text")}
          </li>
          <li>
            <strong>{t("game.mineSweeper.guide.flagging.label")}</strong>{" "}
            {t("game.mineSweeper.guide.flagging.body")}{" "}
            <strong>{t("game.mineSweeper.guide.flagging.flagLabel")}</strong>{" "}
            {t("game.mineSweeper.guide.flagging.tail")}{" "}
            <kbd className="rounded bg-subtle px-1 font-mono">F</kbd>
            {t("game.mineSweeper.guide.flagging.close")}
          </li>
          <li>
            <strong>{t("game.mineSweeper.guide.chording.label")}</strong>{" "}
            {t("game.mineSweeper.guide.chording.text")}
          </li>
        </ul>
      </section>

      <section>
        <h3 className="font-semibold text-ink">{t("game.mineSweeper.guide.solverHeading")}</h3>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>
            <strong>{t("game.mineSweeper.guide.localRules.label")}</strong>{" "}
            {t("game.mineSweeper.guide.localRules.text")}
          </li>
          <li>
            <strong>{t("game.mineSweeper.guide.subsetEquations.label")}</strong>{" "}
            {t("game.mineSweeper.guide.subsetEquations.text")}
          </li>
          <li>
            <strong>{t("game.mineSweeper.guide.backtracking.label")}</strong>{" "}
            {t("game.mineSweeper.guide.backtracking.text")}
          </li>
          <li>
            <strong>{t("game.mineSweeper.guide.noGuess.label")}</strong>{" "}
            {t("game.mineSweeper.guide.noGuess.text")}
          </li>
        </ul>
      </section>

      <section>
        <h3 className="font-semibold text-ink">{t("game.mineSweeper.guide.shortcutsHeading")}</h3>
        <p className="mt-1">
          <kbd className="rounded bg-subtle px-1 font-mono">R</kbd>{" "}
          {t("game.mineSweeper.guide.shortcuts.newBoard")} ·{" "}
          <kbd className="rounded bg-subtle px-1 font-mono">H</kbd>{" "}
          {t("game.mineSweeper.guide.shortcuts.hint")} ·{" "}
          <kbd className="rounded bg-subtle px-1 font-mono">F</kbd>{" "}
          {t("game.mineSweeper.guide.shortcuts.toggleFlagMode")} ·{" "}
          <kbd className="rounded bg-subtle px-1 font-mono">D</kbd>{" "}
          {t("game.mineSweeper.guide.shortcuts.describeBoard")} ·{" "}
          <kbd className="rounded bg-subtle px-1 font-mono">J</kbd>{" "}
          {t("game.mineSweeper.guide.shortcuts.jumpToHint")} ·{" "}
          {t("game.mineSweeper.guide.shortcuts.gridKeys")}
        </p>
      </section>

      <section>
        <h3 className="font-semibold text-ink">
          {t("game.mineSweeper.guide.screenReader.heading")}
        </h3>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>{t("game.mineSweeper.guide.screenReader.coords")}</li>
          <li>{t("game.mineSweeper.guide.screenReader.movement")}</li>
          <li>{t("game.mineSweeper.guide.screenReader.announcements")}</li>
          <li>{t("game.mineSweeper.guide.screenReader.optional")}</li>
        </ul>
      </section>
    </div>
  );
}
