import { createContext, useContext, type ComponentType } from "react";

export type RewardPurpose = "hint-pack" | "bonus-exercise";

type HintAuthorization = {
  authorize: (isCurrent?: () => boolean, purpose?: RewardPurpose) => Promise<"earned" | "dismissed" | "unavailable" | "busy">;
  requiresAd: boolean;
  PrivacyOptions?: ComponentType;
};

const HintAuthorizationContext = createContext<HintAuthorization | null>(null);
export const HintAuthorizationProvider = HintAuthorizationContext.Provider;

export function useHintAuthorization(): HintAuthorization | null {
  return useContext(HintAuthorizationContext);
}
