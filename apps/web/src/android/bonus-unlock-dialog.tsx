"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { RewardedHintDialog } from "@/components/exercises/android-hint-button";
import { useHintAuthorization } from "@/lib/hints/authorization-context";
import {
  canPersistAndroidBonusUnlocks,
  hasPendingAndroidBonusUnlock,
  retryAndroidBonusUnlock,
  unlockAndroidBonus,
} from "./bonus-unlocks";
import { getAndroidIdentity } from "./identity";

type Props = {
  exerciseId: string;
  onClose: () => void;
  onUnlocked: () => void;
};

export function BonusUnlockDialog({ exerciseId, onClose, onUnlocked }: Props) {
  const t = useTranslations("ANDROID_HINT_COPY");
  const authorization = useHintAuthorization();
  const playerId = getAndroidIdentity().id;
  const request = useRef<symbol | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useLayoutEffect(() => () => { request.current = null; }, [exerciseId, playerId]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function confirm() {
    if (!authorization || request.current) return;
    if (!canPersistAndroidBonusUnlocks()) {
      setNotice(t("bonus.storageUnavailable"));
      return;
    }

    const token = Symbol();
    request.current = token;
    const isCurrent = () => request.current === token && getAndroidIdentity().id === playerId;
    setPending(true);
    setNotice(null);
    try {
      const retry = hasPendingAndroidBonusUnlock(exerciseId, playerId);
      if (!retry) {
        const outcome = await authorization.authorize(isCurrent, "bonus-exercise");
        if (!isCurrent()) return;
        if (outcome !== "earned") {
          if (outcome === "unavailable") setNotice(t("unavailable"));
          return;
        }
      }
      const saved = await (retry
        ? retryAndroidBonusUnlock(exerciseId, playerId)
        : unlockAndroidBonus(exerciseId, playerId));
      if (!isCurrent()) return;
      if (saved) onUnlocked();
      else setNotice(t("bonus.saveFailed"));
    } catch {
      if (isCurrent()) setNotice(t("unavailable"));
    } finally {
      if (isCurrent()) {
        request.current = null;
        setPending(false);
      }
    }
  }

  return (
    <RewardedHintDialog
      bonus
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      onConfirm={() => void confirm()}
      pending={pending}
      notice={notice}
      retrySave={hasPendingAndroidBonusUnlock(exerciseId, playerId)}
    />
  );
}
