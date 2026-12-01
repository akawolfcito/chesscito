import { useState, useSyncExternalStore } from "react";
import { useLocale } from "next-intl";
import {
  getAndroidAdPrivacyOptionsRequired,
  showAndroidAdPrivacyOptions,
  subscribeToAndroidAdPrivacyOptions,
} from "./hint-authorization";

export function AndroidAdPrivacyOptions() {
  const locale = useLocale();
  const required = useSyncExternalStore(
    subscribeToAndroidAdPrivacyOptions,
    getAndroidAdPrivacyOptionsRequired,
    () => false,
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!required) return null;
  const spanish = locale === "es";
  return (
    <div className="mt-3">
      <button
        type="button"
        className="min-h-11 rounded px-3 font-semibold underline"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setFailed(false);
          void showAndroidAdPrivacyOptions().then((opened) => {
            setFailed(!opened);
            setBusy(false);
          });
        }}
      >
        {spanish ? "Opciones de privacidad publicitaria" : "Ad privacy options"}
      </button>
      {failed && (
        <p role="status">
          {spanish ? "Las opciones de privacidad no están disponibles." : "Privacy options are unavailable."}
        </p>
      )}
    </div>
  );
}
