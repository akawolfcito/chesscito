import { Capacitor, registerPlugin } from "@capacitor/core";
import { App } from "@capacitor/app";
import { GOOGLE_REDIRECT, QA_GOOGLE_REDIRECT, type GoogleOAuthBridge } from "./google-identity";

const ChesscitoAuth = registerPlugin<{ open(options: { url: string }): Promise<void> }>("ChesscitoAuth");

export async function androidGoogleBridge(): Promise<GoogleOAuthBridge | undefined> {
  if (Capacitor.getPlatform() !== "android" ||
    !Capacitor.isPluginAvailable("App") ||
    !Capacitor.isPluginAvailable("ChesscitoAuth")) return undefined;
  const { id } = await App.getInfo();
  const redirect = `${id}://auth/callback`;
  if (redirect !== GOOGLE_REDIRECT && redirect !== QA_GOOGLE_REDIRECT) return undefined;
  return {
    redirect,
    open: (url) => ChesscitoAuth.open({ url }),
    async getLaunchUrl() {
      return (await App.getLaunchUrl())?.url ?? null;
    },
    addListener: (handler) => App.addListener("appUrlOpen", ({ url }) => handler(url)),
  };
}
