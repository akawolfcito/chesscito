import { Capacitor, registerPlugin } from "@capacitor/core";
import { App } from "@capacitor/app";
import type { GoogleOAuthBridge } from "./google-identity";

const ChesscitoAuth = registerPlugin<{ open(options: { url: string }): Promise<void> }>("ChesscitoAuth");

export function androidGoogleBridge(): GoogleOAuthBridge | undefined {
  if (Capacitor.getPlatform() !== "android" ||
    !Capacitor.isPluginAvailable("App") ||
    !Capacitor.isPluginAvailable("ChesscitoAuth")) return undefined;
  return {
    open: (url) => ChesscitoAuth.open({ url }),
    async getLaunchUrl() {
      return (await App.getLaunchUrl())?.url ?? null;
    },
    addListener: (handler) => App.addListener("appUrlOpen", ({ url }) => handler(url)),
  };
}
