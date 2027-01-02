import { useT } from "@/i18n/react";
import { AI_STRATEGY_LIST } from "../../engine";

export function GuideDialog() {
  const t = useT();
  return (
    <div className="flex flex-col gap-4 text-xs leading-relaxed text-ink-secondary">
      <section className="rounded-xl border border-brand-line bg-brand-soft p-3 text-ink">
        <h3 className="font-bold text-brand-ink">{t("game.chatNoir.guide.winningStrategy")}</h3>
        <p className="mt-1">
          {t("game.chatNoir.guide.strategyPrefix")}{" "}
          <strong>{t("game.chatNoir.guide.strategyPerimeter")}</strong>{" "}
          {t("game.chatNoir.guide.strategySuffix")}
        </p>
      </section>

      <section>
        <h3 className="mb-2 font-bold tracking-wide text-ink-muted uppercase">
          {t("game.chatNoir.guide.howCatAiThinks")}
        </h3>
        <div className="flex flex-col gap-2">
          {AI_STRATEGY_LIST.map((s) => (
            <div key={s.id} className="rounded-xl border border-line bg-subtle p-2.5">
              <div className="font-semibold text-ink">
                {t(s.labelKey)} — {t(s.algorithmNameKey)}
              </div>
              <p className="mt-0.5 text-ink-secondary">{t(s.howItWorksKey)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-subtle p-3">
        <h3 className="font-semibold text-ink">{t("game.chatNoir.guide.inspectorShortcuts")}</h3>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>
            {t("game.chatNoir.guide.shortcuts.whatIfLead")}{" "}
            <strong>{t("game.chatNoir.guide.shortcuts.whatIfName")}</strong>{" "}
            {t("game.chatNoir.guide.shortcuts.whatIfTail")}
          </li>
          <li>
            {t("game.chatNoir.guide.shortcuts.mindLead")}{" "}
            <strong>{t("game.chatNoir.guide.shortcuts.mindName")}</strong>{" "}
            {t("game.chatNoir.guide.shortcuts.mindMiddle")}{" "}
            <code>{t("game.chatNoir.guide.shortcuts.mindStepsChain")}</code>{" "}
            {t("game.chatNoir.guide.shortcuts.mindTail")}
          </li>
          <li>
            {t("game.chatNoir.guide.shortcuts.hintLead")}{" "}
            <strong>{t("game.chatNoir.guide.shortcuts.hintName")}</strong>{" "}
            {t("game.chatNoir.guide.shortcuts.hintTail")}
          </li>
          <li>
            {t("game.chatNoir.guide.shortcuts.touchLead")}{" "}
            <strong>{t("game.chatNoir.guide.shortcuts.touchTap")}</strong>{" "}
            {t("game.chatNoir.guide.shortcuts.touchMiddle")}{" "}
            <strong>{t("game.chatNoir.guide.shortcuts.touchHold")}</strong>{" "}
            {t("game.chatNoir.guide.shortcuts.touchTail")}
          </li>
          <li>
            {t("game.chatNoir.guide.shortcuts.keyboardLead")}{" "}
            <strong>{t("game.chatNoir.guide.shortcuts.keyboardArrows")}</strong>{" "}
            {t("game.chatNoir.guide.shortcuts.keyboardPlace")} <strong>U</strong>{" "}
            {t("game.chatNoir.guide.shortcuts.keyboardUndo")} <strong>R</strong>{" "}
            {t("game.chatNoir.guide.shortcuts.keyboardNewGame")} <strong>D</strong>{" "}
            {t("game.chatNoir.guide.shortcuts.keyboardDescribe")} <strong>J</strong>{" "}
            {t("game.chatNoir.guide.shortcuts.keyboardJumpCat")} <strong>K</strong>{" "}
            {t("game.chatNoir.guide.shortcuts.keyboardJumpHint")}
          </li>
        </ul>
      </section>

      <section>
        <h3 className="font-semibold text-ink">{t("game.chatNoir.guide.screenReader.heading")}</h3>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>{t("game.chatNoir.guide.screenReader.coords")}</li>
          <li>{t("game.chatNoir.guide.screenReader.cellStates")}</li>
          <li>{t("game.chatNoir.guide.screenReader.keys")}</li>
          <li>{t("game.chatNoir.guide.screenReader.optional")}</li>
        </ul>
      </section>

      <section className="border-t border-line pt-3">
        <h3 className="font-semibold text-ink">{t("game.chatNoir.guide.original.heading")}</h3>
        <p className="mt-1">
          {t("game.chatNoir.guide.original.lead")}{" "}
          <a
            href="https://www.gamedesign.jp/flash/chatnoir/chatnoir.html"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-sm font-medium text-brand-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {t("game.chatNoir.guide.original.linkLabel")}
            <span aria-hidden="true"> ↗</span>
            <span className="sr-only"> ({t("game.chatNoir.guide.original.opensNewTab")})</span>
          </a>
        </p>
      </section>
    </div>
  );
}
