"use client";

import { useLayoutEffect, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { LegalFooter } from "./legal-footer";
import { ModeSwitch } from "./mode-switch";
import { resolveOnboardingState } from "@/lib/onboarding/resolve-state";
import type { PreferredMode } from "@/lib/onboarding/types";

export function OnboardingEntry() {
  const t = useTranslations("onboarding");
  const [lastUsedMode, setLastUsedMode] = useState<PreferredMode | null>(null);

  useLayoutEffect(() => {
    function syncLastUsedMode() {
      const values = new Map(document.cookie.split(";").map((part) => {
        const [name, ...value] = part.trim().split("=");
        return [name, value.join("=")];
      }));
      const state = resolveOnboardingState({
        get: (name) => {
          const value = values.get(name);
          return value === undefined ? undefined : { value };
        },
      });
      setLastUsedMode(state.preferredMode);
    }

    syncLastUsedMode();
    // Returning via browser history can restore this page without remounting it.
    window.addEventListener("pageshow", syncLastUsedMode);
    return () => window.removeEventListener("pageshow", syncLastUsedMode);
  }, []);

  return (
    <main className="landing-home">
      <div className="landing-home-screen">
        <Image
          className="landing-home-background"
          src="/art/landing-home/background.webp"
          width={820}
          height={1458}
          alt=""
          unoptimized
          loading="eager"
        />
        <header className="landing-home-header">
          <h1>
            <Image
              className="landing-home-title"
              src="/art/landing-home/title.webp"
              width={650}
              height={293}
              alt="Chesscito"
              unoptimized
              loading="eager"
            />
          </h1>
          <p className="landing-home-tagline">{t("tagline")}</p>
        </header>
        <div className="landing-home-scene">
          <Image
            className="landing-home-avatar"
            src="/art/landing-home/avatar.webp"
            width={570}
            height={936}
            alt=""
            unoptimized
            loading="eager"
            fetchPriority="high"
          />
        </div>
        <ModeSwitch lastUsedMode={lastUsedMode} />
        <footer className="landing-home-footer">
          <LegalFooter
            privacyLabel={t("legal.privacy")}
            termsLabel={t("legal.terms")}
            supportLabel={t("legal.support")}
          />
        </footer>
      </div>
    </main>
  );
}
