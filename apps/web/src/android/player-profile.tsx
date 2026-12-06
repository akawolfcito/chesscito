import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Content as DialogContent } from "@radix-ui/react-dialog";
import { useTranslations } from "next-intl";
import { PlayerAvatar } from "@/components/identity/player-avatar";
import { PlayerIdentityPill } from "@/components/identity/player-identity-pill";
import { ThemeAssetPicture } from "@/components/themes/theme-asset-picture";
import { Sheet, SheetClose, SheetOverlay, SheetPortal, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { guestSeed } from "@/lib/identity/guest-id";
import {
  deriveAvatarVariant,
  formatGuestNickname,
  formatNicknameCompact,
  validateNickname,
  type NicknameValidation,
} from "@/lib/identity/identity-lite";
import { useNicknameTokens } from "@/lib/identity/use-nickname-tokens";
import { useThemeBackground } from "@/lib/themes/use-theme-background";
import { getAndroidIdentity, saveAndroidNickname } from "./identity";

type GoogleState = "guest" | "linked" | "unavailable";
type GoogleIssue = "cancelled" | "conflict" | "failed" | "restore-unavailable" | "backup-unavailable";
export type AndroidProfileGoogle = {
  getState(): Promise<GoogleState>;
  subscribe(listener: () => void): () => void;
  linkGoogle(): Promise<void>;
  signOut?(): Promise<void>;
  canRestore(): boolean;
  restoreWithGoogle(): Promise<void>;
  wasRestored(): boolean;
  getIssue(): GoogleIssue | null;
};

export type AndroidBackupAccount = {
  getState(): Promise<"hidden" | "active" | "pending" | "deleted">;
  deleteAccount(): Promise<void>;
  deletesLocalProfile?: boolean;
};

type ValidationError = Extract<NicknameValidation, { ok: false }>["reason"] | "storage";

function GoogleProfileAction({ google }: { google: AndroidProfileGoogle }) {
  const t = useTranslations("ANDROID_PROFILE_COPY");
  const [status, setStatus] = useState<GoogleState>("unavailable");
  const [connecting, setConnecting] = useState<"link" | "restore" | "logout">();
  const [issue, setIssue] = useState<GoogleIssue | null>(null);

  useEffect(() => {
    let active = true;
    function refresh() {
      if (!active) return;
      setIssue(google.getIssue());
      void google.getState().then(
        (next) => { if (active) setStatus(next); },
        () => { if (active) setStatus("unavailable"); },
      );
    }
    refresh();
    const unsubscribe = google.subscribe(refresh);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [google]);

  async function launch(operation: "link" | "restore" | "logout") {
    setConnecting(operation);
    setIssue(null);
    try {
      if (operation === "link") await google.linkGoogle();
      else if (operation === "restore") await google.restoreWithGoogle();
      else await google.signOut?.();
    } catch {
      setIssue(google.getIssue() ?? "failed");
    } finally {
      setConnecting(undefined);
    }
  }

  if (status === "unavailable") return null;
  if (status === "linked") return (
    <div className="mt-3 text-sm">
      <p role="status">{t("googleLinked")}</p>
      {google.signOut && (
        <button type="button" className="min-h-11 underline" disabled={Boolean(connecting)} onClick={() => void launch("logout")}>
          {t("googleSignOut")}
        </button>
      )}
      {issue && <p role="alert">{t("googleIssues." + issue)}</p>}
    </div>
  );
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4">
      <button
        type="button"
        className="min-h-11 text-left text-sm font-semibold underline"
        disabled={Boolean(connecting)}
        onClick={() => void launch("link")}
      >
        {connecting === "link" ? t("googleLinking") : t("googleAttachProgress")}
      </button>
      {google.canRestore() && (
        <button
          type="button"
          className="min-h-11 text-left text-sm font-semibold underline"
          disabled={Boolean(connecting)}
          onClick={() => void launch("restore")}
        >
          {connecting === "restore" ? t("googleLinking") : t("googleRestore")}
        </button>
      )}
      {issue && <p role="status" className="w-full text-sm text-red-900">{t("googleIssues." + issue)}</p>}
    </div>
  );
}

function BackupAccountAction({ account, onRemoved }: {
  account: AndroidBackupAccount;
  onRemoved(): void;
}) {
  const t = useTranslations("ANDROID_PROFILE_COPY");
  const names = useTranslations("DISPLAY_NAME_COPY");
  const [status, setStatus] = useState<Awaited<ReturnType<AndroidBackupAccount["getState"]>>>("hidden");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void account.getState().then((state) => {
      if (!active) return;
      setStatus(state);
      if (state === "deleted") onRemoved();
    }).catch(() => {});
    return () => { active = false; };
  }, [account, onRemoved]);

  async function remove() {
    setBusy(true);
    setFailed(false);
    try {
      await account.deleteAccount();
      setStatus("deleted");
      onRemoved();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (status === "hidden") return null;
  if (status === "deleted") return <p className="mt-3 text-sm" role="status">{t("backupDeleted")}</p>;
  return (
    <div className="mt-3 text-sm">
      {failed && <p role="alert">{t(account.deletesLocalProfile ? "webBackupDeleteError" : "backupDeleteError")}</p>}
      {confirm ? (
        <>
          <p>{t(account.deletesLocalProfile ? "webBackupDeleteConfirm" : "backupDeleteConfirm")}</p>
          <div className="flex gap-4">
            <button type="button" disabled={busy} className="min-h-11 font-semibold underline" onClick={() => void remove()}>
              {busy ? t("backupDeleting") : t("backupDelete")}
            </button>
            <button type="button" disabled={busy} className="min-h-11 underline" onClick={() => setConfirm(false)}>{names("cancel")}</button>
          </div>
        </>
      ) : (
        <button type="button" className="min-h-11 underline" onClick={() => setConfirm(true)}>
          {status === "pending" ? t("backupDeleteRetry") : t("backupDelete")}
        </button>
      )}
    </div>
  );
}

export function AndroidPlayerProfile({ google, account }: { google?: AndroidProfileGoogle; account?: AndroidBackupAccount }) {
  const t = useTranslations("ANDROID_PROFILE_COPY");
  const names = useTranslations("DISPLAY_NAME_COPY");
  const tokens = useNicknameTokens();
  const nameId = useId();
  const missionBackground = useThemeBackground("shared.mission-panel");
  const [identity, setIdentity] = useState(getAndroidIdentity);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<ValidationError>();
  const [saving, setSaving] = useState(false);
  const [backupRemoved, setBackupRemoved] = useState(false);
  const markBackupRemoved = useCallback(() => setBackupRemoved(true), []);
  const variant = deriveAvatarVariant(guestSeed(identity.id));
  const name = identity.nickname ?? formatGuestNickname(variant, tokens);
  const compactName = identity.nickname ?? formatNicknameCompact(variant, tokens);

  function updateOpen(next: boolean) {
    setOpen(next);
    if (next) {
      setDraft(identity.nickname ?? "");
      setError(undefined);
      if (!account?.deletesLocalProfile) setBackupRemoved(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const validated = validateNickname(draft);
    if (!validated.ok) {
      setError(validated.reason);
      return;
    }
    setSaving(true);
    const updated = await saveAndroidNickname(validated.value);
    setSaving(false);
    if (!updated) {
      setError("storage");
      return;
    }
    setIdentity(updated);
    setOpen(false);
  }

  return (
    <Sheet open={open} onOpenChange={updateOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label={t("open", { name })}
          className="candy-tray-pill inline-flex min-h-11 max-w-[min(44vw,10rem)] items-center px-2.5 text-sm"
          data-testid="android-profile-trigger"
        >
          <PlayerIdentityPill variant={variant} name={compactName} />
        </button>
      </SheetTrigger>
      <SheetPortal>
        <SheetOverlay className="candy-modal-scrim z-[70]" />
        <DialogContent
          data-testid="android-profile-panel"
          aria-describedby={undefined}
          className="fixed left-[calc(1rem_+_env(safe-area-inset-left,0px))] right-[calc(1rem_+_env(safe-area-inset-right,0px))] top-[calc((100%_+_env(safe-area-inset-top,0px)_-_env(safe-area-inset-bottom,0px))/2)] z-[70] mx-auto max-h-[calc(100dvh_-_2rem_-_env(safe-area-inset-top,0px)_-_env(safe-area-inset-bottom,0px))] max-w-[340px] -translate-y-1/2 overflow-y-auto overscroll-contain"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.focus({ preventScroll: true });
          }}
        >
          <div
            className="relative min-h-[320px] bg-[length:100%_100%] bg-no-repeat px-[13%] pb-[12%] pt-[9%] text-[var(--paper-text)] [font-family:var(--font-fredoka),sans-serif]"
            style={{ backgroundImage: missionBackground }}
          >
            <SheetClose asChild>
              <button type="button" aria-label={t("close")} className="candy-close-asset-button absolute right-[4%] top-3 z-10">
                <ThemeAssetPicture slot="shared.close" alt="" aria-hidden="true" className="size-10 object-contain" draggable={false} />
              </button>
            </SheetClose>
            <SheetTitle className="pr-10 text-2xl font-extrabold tracking-wide text-[var(--paper-text)] [text-shadow:0_1px_0_rgba(255,245,215,0.7)]">
              {t("title")}
            </SheetTitle>
            <div className="mt-3 flex min-w-0 items-center gap-3">
              <PlayerAvatar variant={variant} size="lg" />
              <p className="min-w-0 break-words text-lg font-semibold">{name}</p>
            </div>
            <form className="mt-3 space-y-2" onSubmit={submit}>
              <label htmlFor={nameId} className="block font-semibold">{t("nickname")}</label>
              <input
                id={nameId}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? nameId + "-error" : undefined}
                className="min-h-11 w-full rounded-xl border border-[#b3934f] bg-[#fff3ce] px-3 text-[var(--paper-text)] placeholder:text-[#73502b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#6c3b93]"
                value={draft}
                maxLength={18}
                placeholder={t("nicknamePlaceholder")}
                autoComplete="off"
                onChange={(event) => {
                  setDraft(event.target.value);
                  if (error) setError(undefined);
                }}
              />
              {error && <p id={nameId + "-error"} role="alert" className="text-sm text-red-900">{t("errors." + error)}</p>}
              <button type="submit" className="principal-button principal-button-medium principal-button--purple !h-11 !w-full !text-base" disabled={saving}><span className="principal-button-label">{names("save")}</span></button>
            </form>
            {google && !(backupRemoved && account?.deletesLocalProfile) && (
              <GoogleProfileAction key={backupRemoved ? "guest" : "current"} google={google} />
            )}
            {account && open && <BackupAccountAction account={account} onRemoved={markBackupRemoved} />}
          </div>
        </DialogContent>
      </SheetPortal>
    </Sheet>
  );
}
