import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import type { PreferredMode } from "@/lib/onboarding/types";

/**
 * Product links and their pending state during document navigation.
 */
export function ModeSwitch({ lastUsedMode }: { lastUsedMode: PreferredMode | null }) {
  const t = useTranslations("onboarding.slide4");
  const labelId = useId();
  const [pendingMode, setPendingMode] = useState<PreferredMode | null>(null);
  // State updates are asynchronous. This ref closes the small gap before
  // React commits `pendingMode`, so a double tap cannot queue a second
  // document navigation.
  const navigationStartedRef = useRef(false);
  const frameIdsRef = useRef<number[]>([]);

  const halves = [
    { mode: "learn" as const, label: t("learnLabel"), imageHeight: 409 },
    { mode: "play" as const, label: t("playLabel"), imageHeight: 397 },
  ];

  useEffect(() => {
    const frameIds = frameIdsRef.current;

    function cancelNavigationFrames() {
      frameIds.forEach((id) => window.cancelAnimationFrame(id));
      frameIds.length = 0;
    }

    function resetAfterReturn(event: PageTransitionEvent) {
      if (!event.persisted) return;
      cancelNavigationFrames();
      navigationStartedRef.current = false;
      setPendingMode(null);
    }

    window.addEventListener("pageshow", resetAfterReturn);
    return () => {
      window.removeEventListener("pageshow", resetAfterReturn);
      cancelNavigationFrames();
    };
  }, []);

  const scheduleFrame = (callback: FrameRequestCallback) => {
    const id = window.requestAnimationFrame(callback);
    frameIdsRef.current.push(id);
  };

  const emitSelectionEvent = (
    event: "selection_tap" | "selection_feedback_painted",
    mode: PreferredMode,
    at: number,
    tapAt: number,
  ) => {
    // The landing has no client telemetry transport. Keep these as User Timing
    // marks plus DOM events so a RUM bridge can consume them without adding a
    // second request to this critical navigation path. Detail is deliberately
    // limited to the selected product and elapsed client time.
    performance.mark(event);
    window.dispatchEvent(
      new CustomEvent(`chesscito:${event}`, {
        detail: { mode, at, elapsedMs: at - tapAt },
      }),
    );
  };

  const beginNavigation = (
    event: MouseEvent<HTMLAnchorElement>,
    mode: PreferredMode,
  ) => {
    if (navigationStartedRef.current) {
      event.preventDefault();
      return;
    }

    // Keep the real href for no-JS/native-link accessibility, but defer this
    // ordinary activation by two frames: one commits the pending UI and one
    // lets the browser paint it before the cross-origin document unloads.
    event.preventDefault();
    navigationStartedRef.current = true;
    const destination = event.currentTarget.href;
    const tapAt = performance.now();
    setPendingMode(mode);
    emitSelectionEvent("selection_tap", mode, tapAt, tapAt);

    scheduleFrame(() => {
      const paintedAt = performance.now();
      emitSelectionEvent("selection_feedback_painted", mode, paintedAt, tapAt);
      scheduleFrame(() => window.location.assign(destination));
    });
  };

  return (
    <div className="onboarding-mode-switch-wrap">
      <div
        className="onboarding-mode-switch"
        role="group"
        aria-label={t("titleAlt")}
        aria-busy={pendingMode !== null}
        data-pending={pendingMode ?? undefined}
      >
        {halves.map(({ mode, label, imageHeight }) => {
          const isLastUsed = lastUsedMode === mode;
          return (
            <div className="onboarding-mode-option" key={mode}>
              <a
                href={`/api/enter?mode=${mode}`}
                className="onboarding-mode-link"
                aria-describedby={isLastUsed ? labelId : undefined}
                aria-disabled={pendingMode !== null}
                onClick={(event) => beginNavigation(event, mode)}
              >
                <Image
                  src={`/art/landing-home/${mode}.webp`}
                  width={450}
                  height={imageHeight}
                  alt=""
                  unoptimized
                  loading="eager"
                />
                <span className="onboarding-mode-label">{label}</span>
              </a>
              {isLastUsed && (
                <span id={labelId} className="onboarding-last-used">
                  {t("lastUsed")}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {pendingMode ? (
        <p className="onboarding-mode-switch-status" role="status" aria-live="polite">
          <span className="onboarding-mode-switch-spinner" aria-hidden="true" />
          {t(pendingMode === "learn" ? "openingLearn" : "openingPlay")}
        </p>
      ) : null}
    </div>
  );
}
