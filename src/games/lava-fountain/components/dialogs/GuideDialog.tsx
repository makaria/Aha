import { useT } from "@/i18n/react";

export function GuideDialog() {
  const t = useT();
  return (
    <div className="flex flex-col gap-4 text-sm leading-relaxed text-ink-secondary">
      <section>
        <h3 className="font-semibold text-ink">{t("game.lavaFountain.guide.objectiveHeading")}</h3>
        <p className="mt-1">
          {t("game.lavaFountain.guide.objective.lead")}{" "}
          <strong className="text-brand-ink">
            {t("game.lavaFountain.guide.objective.fireTotem")}
          </strong>{" "}
          {t("game.lavaFountain.guide.objective.mid")}{" "}
          <strong className="text-(--lf-water-counter-ink)">
            {t("game.lavaFountain.guide.objective.waterTotem")}
          </strong>
          {t("game.lavaFountain.guide.objective.tail")}
        </p>
      </section>

      <section>
        <h3 className="font-semibold text-ink">{t("game.lavaFountain.guide.rulesHeading")}</h3>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
          <li>
            <strong>{t("game.lavaFountain.guide.rules.orderLabel")}</strong>{" "}
            {t("game.lavaFountain.guide.rules.orderText")}
          </li>
          <li>
            <strong>{t("game.lavaFountain.guide.rules.neighbourhood.label")}</strong>{" "}
            {t("game.lavaFountain.guide.rules.neighbourhood.body1")}{" "}
            <strong>{t("game.lavaFountain.guide.rules.neighbourhood.cross")}</strong>{" "}
            {t("game.lavaFountain.guide.rules.neighbourhood.body2")}{" "}
            <strong>{t("game.lavaFountain.guide.rules.neighbourhood.diagonal")}</strong>{" "}
            {t("game.lavaFountain.guide.rules.neighbourhood.body3")}{" "}
            <strong>{t("game.lavaFountain.guide.rules.neighbourhood.burst")}</strong>{" "}
            {t("game.lavaFountain.guide.rules.neighbourhood.body4")}{" "}
            <strong>{t("game.lavaFountain.guide.rules.neighbourhood.wrap")}</strong>{" "}
            {t("game.lavaFountain.guide.rules.neighbourhood.body5")}
          </li>
          <li>
            <strong>{t("game.lavaFountain.guide.rules.parityLabel")}</strong>{" "}
            {t("game.lavaFountain.guide.rules.parityBody")}{" "}
            <strong>{t("game.lavaFountain.guide.rules.parityToggle")}</strong>{" "}
            {t("game.lavaFountain.guide.rules.parityTail")}
          </li>
        </ul>
      </section>

      <section>
        <h3 className="font-semibold text-ink">{t("game.lavaFountain.guide.strategiesHeading")}</h3>
        <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-xs">
          <li>
            <strong>{t("game.lavaFountain.guide.strategies.footprintsLabel")}</strong>{" "}
            {t("game.lavaFountain.guide.strategies.footprintsBody1")}{" "}
            <code className="rounded bg-subtle px-1 font-mono">+</code>
            {t("game.lavaFountain.guide.strategies.footprintsBody2")}{" "}
            <em>{t("game.lavaFountain.guide.strategies.moltenCore")}</em>{" "}
            {t("game.lavaFountain.guide.strategies.or")}{" "}
            <em>{t("game.lavaFountain.guide.strategies.draenorSpire")}</em>
            {t("game.lavaFountain.guide.strategies.footprintsTail")}
          </li>
          <li>
            <strong>{t("game.lavaFountain.guide.strategies.diagonalLabel")}</strong>{" "}
            {t("game.lavaFountain.guide.strategies.diagonalText")}
          </li>
          <li>
            <strong>{t("game.lavaFountain.guide.strategies.chaseLabel")}</strong>{" "}
            {t("game.lavaFountain.guide.strategies.chaseBody1")}{" "}
            <code className="rounded bg-subtle px-1 font-mono">●●●..</code> &rarr;{" "}
            {t("game.lavaFountain.guide.strategies.chasePressTop")}{" "}
            <code className="rounded bg-subtle px-1 font-mono">.●...</code>
            {t("game.lavaFountain.guide.strategies.chaseOrBottom")}{" "}
            <code className="rounded bg-subtle px-1 font-mono">..●●●</code> &rarr;{" "}
            {t("game.lavaFountain.guide.strategies.chasePressTop")}{" "}
            <code className="rounded bg-subtle px-1 font-mono">...●.</code>
            {t("game.lavaFountain.guide.strategies.chaseBody5")}{" "}
            <strong>{t("game.lavaFountain.guide.strategies.chaseHint")}</strong>{" "}
            {t("game.lavaFountain.guide.strategies.chaseBody6")}
          </li>
        </ul>
      </section>

      <section>
        <h3 className="font-semibold text-ink">{t("game.lavaFountain.guide.toolsHeading")}</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
          <li>
            <strong>H</strong>: {t("game.lavaFountain.guide.tools.hintDesc")} &nbsp;·&nbsp;{" "}
            <strong>R</strong>: {t("game.lavaFountain.guide.tools.retryDesc")} &nbsp;·&nbsp;{" "}
            <strong>N</strong>: {t("game.lavaFountain.guide.tools.newGameDesc")} &nbsp;·&nbsp;{" "}
            <strong>D</strong>: {t("game.lavaFountain.guide.tools.describeDesc")} &nbsp;·&nbsp;{" "}
            <strong>J</strong>: {t("game.lavaFountain.guide.tools.jumpDesc")}
          </li>
          <li>
            <strong>{t("game.lavaFountain.guide.tools.forgeSaveLabel")}</strong>
            {t("game.lavaFountain.guide.tools.forgeSaveText1")}{" "}
            <strong>{t("game.lavaFountain.guide.tools.forgeWord")}</strong>{" "}
            {t("game.lavaFountain.guide.tools.forgeSaveText2")}{" "}
            <strong>{t("game.lavaFountain.guide.tools.saveWord")}</strong>{" "}
            {t("game.lavaFountain.guide.tools.forgeSaveText3")}{" "}
            <strong>{t("game.lavaFountain.guide.tools.boardsWord")}</strong>{" "}
            {t("game.lavaFountain.guide.tools.forgeSaveText4")}
          </li>
        </ul>
      </section>

      <section>
        <h3 className="font-semibold text-ink">
          {t("game.lavaFountain.guide.screenReader.heading")}
        </h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
          <li>{t("game.lavaFountain.guide.screenReader.coords")}</li>
          <li>{t("game.lavaFountain.guide.screenReader.movement")}</li>
          <li>{t("game.lavaFountain.guide.screenReader.announcements")}</li>
          <li>{t("game.lavaFountain.guide.screenReader.optional")}</li>
        </ul>
      </section>
    </div>
  );
}
