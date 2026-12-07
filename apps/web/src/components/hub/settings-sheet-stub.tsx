"use client";
import { IS_LOCAL_LEARN, WEB_LEARN_PATH } from "@/lib/runtime-platform";
import { isLearnMode } from "@/lib/feature-flags";
import { useMiniPay } from "@/hooks/use-minipay";
import { useLocale, useTranslations } from "next-intl";

type Props = { buildSha: string };

function DisabledToggle({ label, tooltip }: { label: string; tooltip: string }) {
  return (
    <button
      type="button"
      disabled
      title={tooltip}
      className="settings-toggle settings-toggle--disabled"
    >
      {label}
    </button>
  );
}

export function SettingsSheetStub({ buildSha }: Props) {
  const t = useTranslations("SETTINGS_STUB_COPY");
  const locale = useLocale();
  const { isMiniPay, isReady } = useMiniPay();
  const showTraining = !IS_LOCAL_LEARN && isLearnMode() &&
    process.env.NEXT_PUBLIC_CHESSCITO_LEARN_WEB_ENABLED === "1" && isReady && !isMiniPay;
  return (
    <div className="settings-stub">
      <h2 className="language-modal-title">{t("title")}</h2>
      <div className="settings-stub-version">
        {t("versionChipLabel", { sha: buildSha })}
      </div>
      {showTraining && (
        <a className="settings-toggle" href={WEB_LEARN_PATH + (locale === "es" ? "/es" : "")}>
          {t("browserTraining")}
        </a>
      )}
      <div className="settings-stub-toggles">
        <DisabledToggle label={t("themeToggleLabel")} tooltip={t("comingSoonTooltip")} />
        <DisabledToggle label={t("hapticsToggleLabel")} tooltip={t("comingSoonTooltip")} />
        <DisabledToggle label={t("languageToggleLabel")} tooltip={t("comingSoonTooltip")} />
      </div>
    </div>
  );
}
