"use client";
import { IS_LOCAL_LEARN, WEB_LEARN_PATH } from "@/lib/runtime-platform";
import { isLearnMode } from "@/lib/feature-flags";
import { useMiniPay } from "@/hooks/use-minipay";
import { useLocale, useTranslations } from "next-intl";

import { LanguagePreferences } from "@/components/hub/language-chip";

type Props = { buildSha: string; onApplyLanguage: () => void };

export function LearnSettings({ buildSha, onApplyLanguage }: Props) {
  const t = useTranslations("SETTINGS_STUB_COPY");
  const locale = useLocale();
  const { isMiniPay, isReady } = useMiniPay();
  const showTraining = !IS_LOCAL_LEARN && isLearnMode() &&
    process.env.NEXT_PUBLIC_CHESSCITO_LEARN_WEB_ENABLED === "1" && isReady && !isMiniPay;
  return (
    <div className="learn-settings-panel">
      <h2 className="language-modal-title">{t("title")}</h2>
      <div className="learn-settings-version">
        {t("versionChipLabel", { sha: buildSha })}
      </div>
      {showTraining && (
        <a className="settings-toggle" href={WEB_LEARN_PATH + (locale === "es" ? "/es" : "")}>
          {t("browserTraining")}
        </a>
      )}
      <h3 className="settings-language-heading">{t("languageToggleLabel")}</h3>
      <LanguagePreferences onApply={onApplyLanguage} />
    </div>
  );
}
