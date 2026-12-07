"use client";

import { useTranslations } from "next-intl";
import { LearnSettings } from "@/components/hub/learn-settings";
import { ThemeAssetPicture } from "@/components/themes/theme-asset-picture";
import { Sheet, SheetClose, SheetContent } from "@/components/ui/sheet";
import { useThemeBackground } from "@/lib/themes/use-theme-background";

/** The settings panel both hubs open from their header gear (language, version). */
export function HubSettingsSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("SETTINGS_STUB_COPY");
  const background = useThemeBackground("shared.panel-bg");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="center"
        hideClose
        title={t("title")}
        className="bg-[length:100%_100%] bg-no-repeat"
        style={{ backgroundImage: background }}
      >
        <SheetClose
          className="candy-close-asset-button absolute right-[4%] top-[4%] z-10"
          aria-label={t("closeAriaLabel")}
        >
          <ThemeAssetPicture
            slot="shared.close"
            alt=""
            className="h-10 w-10 object-contain"
            draggable={false}
          />
        </SheetClose>
        <div className="arena-result-popup-content">
          <LearnSettings
            buildSha={process.env.NEXT_PUBLIC_BUILD_SHA ?? "dev"}
            onApplyLanguage={() => onOpenChange(false)}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
