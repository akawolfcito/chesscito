"use client";

import { Content as DialogContent } from "@radix-ui/react-dialog";
import { useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { useTranslations } from "next-intl";
import { PrincipalButton } from "@/components/scene-rooted/principal-button";
import { ThemeAssetPicture } from "@/components/themes/theme-asset-picture";
import { Sheet, SheetClose, SheetDescription, SheetOverlay, SheetPortal, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { BoardPosition } from "@/lib/game/types";
import { useHintAuthorization } from "@/lib/hints/authorization-context";
import { useThemeBackground } from "@/lib/themes/use-theme-background";

type Props = {
  firstStep: BoardPosition | null;
  onReveal: (square: BoardPosition | null) => void;
};

export function AndroidHintButton({ firstStep, onReveal }: Props) {
  const t = useTranslations("PEONES_HINT_COPY");
  const copy = useTranslations("ANDROID_HINT_COPY");
  const authorization = useHintAuthorization();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "pending" | "revealed" | "unavailable">("idle");
  const generation = useRef(0);
  const inProgress = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const file = firstStep?.file;
  const rank = firstStep?.rank;

  useLayoutEffect(() => {
    setState("idle");
    setOpen(false);
    return () => {
      generation.current += 1;
      if (timer.current !== undefined) clearTimeout(timer.current);
      onReveal(null);
    };
  }, [file, rank, onReveal]);

  async function reveal() {
    if (!authorization || file === undefined || rank === undefined || inProgress.current || state === "revealed") return;
    inProgress.current = true;
    setOpen(false);
    setState("pending");

    const activeGeneration = generation.current;
    const result = await authorization.authorize().catch(() => "unavailable");
    inProgress.current = false;

    if (activeGeneration !== generation.current) return;
    if (result !== "earned") {
      setState(result === "unavailable" ? "unavailable" : "idle");
      return;
    }

    onReveal({ file, rank });
    setState("revealed");
    timer.current = setTimeout(() => {
      onReveal(null);
      setState("idle");
    }, 4000);
  }

  if (!authorization) return null;

  const pin = (
    <button
      type="button"
      aria-busy={state === "pending"}
      aria-label={firstStep ? t("pinLabel") : t("unavailable")}
      className="action-pin action-pin--pin flex flex-col items-center gap-1 disabled:opacity-50"
      disabled={!firstStep || state === "pending" || state === "revealed"}
      onClick={authorization.requiresAd ? undefined : () => void reveal()}
    >
      <span className="action-pin-submit-pedestal relative flex shrink-0 items-center justify-center">
        <ThemeAssetPicture slot="peones.hint" alt="" aria-hidden="true" className="object-contain" draggable={false} />
      </span>
      <span className="action-pin-label game-label text-nano font-bold uppercase tracking-[0.12em] text-[rgba(63,34,8,0.85)]">
        {t("pinLabel")}
      </span>
    </button>
  );

  return (
    <>
      {authorization.requiresAd ? (
        <RewardedHintDialog open={open} onOpenChange={setOpen} trigger={pin} onConfirm={() => void reveal()} />
      ) : pin}
      {state === "unavailable" && <span role="status">{copy("unavailable")}</span>}
    </>
  );
}


export function RewardedHintDialog({ open, onOpenChange, trigger, onConfirm, progressive = false, bonus = false, pending = false, notice, retrySave = false }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactElement;
  onConfirm: () => void;
  progressive?: boolean;
  bonus?: boolean;
  pending?: boolean;
  notice?: string | null;
  retrySave?: boolean;
}) {
  const copy = useTranslations("ANDROID_HINT_COPY");
  const missionBackground = useThemeBackground("shared.mission-panel");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {trigger && <SheetTrigger asChild>{trigger}</SheetTrigger>}
      <SheetPortal>
        <SheetOverlay className="candy-modal-scrim z-[70]" />
        <DialogContent
          data-testid={bonus ? "android-bonus-panel" : "android-hint-panel"}
          className="fixed left-[calc(1rem_+_env(safe-area-inset-left,0px))] right-[calc(1rem_+_env(safe-area-inset-right,0px))] top-[calc((100%_+_env(safe-area-inset-top,0px)_-_env(safe-area-inset-bottom,0px))/2)] z-[70] mx-auto max-h-[calc(100dvh_-_2rem_-_env(safe-area-inset-top,0px)_-_env(safe-area-inset-bottom,0px))] max-w-[288px] -translate-y-1/2 overflow-y-auto overscroll-contain"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.focus({ preventScroll: true });
          }}
        >
          <div
            className="relative flex aspect-[504/532] min-h-min flex-col items-center bg-[length:100%_100%] bg-no-repeat px-[12%] py-[9%]"
            style={{ backgroundImage: missionBackground }}
          >
            <SheetClose asChild>
              <button
                type="button"
                aria-label={copy("cancel")}
                className="candy-close-asset-button absolute right-[4%] top-[4%] z-10"
              >
                <ThemeAssetPicture slot="shared.close" alt="" aria-hidden="true" className="h-10 w-10 object-contain" draggable={false} />
              </button>
            </SheetClose>
            <SheetTitle className="fantasy-title w-full pr-10 text-2xl font-extrabold tracking-wide text-[rgba(63,34,8,0.95)] [text-shadow:0_1px_0_rgba(255,245,215,0.7)]">
              {copy(bonus ? "bonus.title" : "title")}
            </SheetTitle>
            <div className="flex flex-1 flex-col items-center justify-center">
              <ThemeAssetPicture
                slot={bonus ? "shared.star" : "peones.hint"}
                alt=""
                aria-hidden="true"
                className="mt-2 size-16 object-contain drop-shadow-[0_3px_10px_rgba(120,65,5,0.45)]"
                draggable={false}
              />
              <SheetDescription className="mt-2 max-w-48 text-center text-sm font-medium leading-snug text-[rgba(110,65,15,0.85)] [text-shadow:0_1px_0_rgba(255,245,215,0.55)]">
                {copy(bonus ? "bonus.prompt" : progressive ? "progressiveReward" : "prompt")}
              </SheetDescription>
              <PrincipalButton size="medium" className="principal-button--purple mt-4 !h-[52px] !w-[180px] max-w-full !text-base" disabled={pending} aria-busy={pending} onClick={onConfirm}>
                {copy(retrySave ? "bonus.retrySave" : "confirm")}
              </PrincipalButton>
              {notice && <p role="status" className="text-center text-xs text-[#643917]">{notice}</p>}
            </div>
          </div>
        </DialogContent>
      </SheetPortal>
    </Sheet>
  );
}
