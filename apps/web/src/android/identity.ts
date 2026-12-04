import { IS_WEB_LEARN } from "@/lib/runtime-platform";
import { validateNickname } from "@/lib/identity/identity-lite";

import { ANDROID_IDENTITY_KEY, type AndroidProgressStore } from "./progress-store";

const storageKey = "chesscito:android:identity:v1";
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type AndroidIdentity = { id: string; nickname: string | null };

let memoryIdentity: AndroidIdentity | undefined;
let storage: Pick<AndroidProgressStore, "getItem" | "setItem"> | undefined;
let saved: (() => void) | undefined;

export function createLocalPlayerId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

function decodeAndroidIdentity(raw: string | null): AndroidIdentity | undefined {
  if (!raw) return undefined;
  try {
    const stored = JSON.parse(raw) as Partial<AndroidIdentity> | null;
    if (typeof stored?.id !== "string" || !uuidV4.test(stored.id)) return undefined;
    const nickname = typeof stored.nickname === "string" ? validateNickname(stored.nickname) : null;
    return { id: stored.id, nickname: nickname?.ok ? nickname.value : null };
  } catch {
    return undefined;
  }
}

export function getAndroidIdentity(): AndroidIdentity {
  if (memoryIdentity) return memoryIdentity;
  if (IS_WEB_LEARN) return memoryIdentity = { id: createLocalPlayerId(), nickname: null };
  let stored: AndroidIdentity | undefined;
  try {
    stored = decodeAndroidIdentity(localStorage.getItem(storageKey));
  } catch {
    // A guest can still train when device storage is temporarily unavailable.
  }
  memoryIdentity = stored ?? { id: createLocalPlayerId(), nickname: null };
  if (!stored) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(memoryIdentity));
    } catch {
      // Retain a stable identity for the running session.
    }
  }
  return memoryIdentity;
}

export async function configureAndroidIdentity(
  store: Pick<AndroidProgressStore, "getItem" | "setItem">,
  onSaved: () => void,
) {
  storage = store;
  saved = onSaved;
  if (store.getItem(ANDROID_IDENTITY_KEY)) refreshAndroidIdentity();
  else {
    await store.setItem(ANDROID_IDENTITY_KEY, JSON.stringify(getAndroidIdentity()));
    if (IS_WEB_LEARN) refreshAndroidIdentity();
  }
}

function refreshAndroidIdentity() {
  const identity = decodeAndroidIdentity(storage?.getItem(ANDROID_IDENTITY_KEY) ?? null);
  if (!identity) return;
  memoryIdentity = identity;
  if (IS_WEB_LEARN) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(identity));
  } catch {
    // The IndexedDB profile is authoritative once migrated or restored.
  }
}

export async function saveAndroidNickname(nickname: string): Promise<AndroidIdentity | null> {
  const validated = validateNickname(nickname);
  if (!validated.ok) return null;
  const identity = { ...getAndroidIdentity(), nickname: validated.value };
  try {
    const value = JSON.stringify(identity);
    if (storage) await storage.setItem(ANDROID_IDENTITY_KEY, value);
    try {
      if (!IS_WEB_LEARN) localStorage.setItem(storageKey, value);
    } catch (error) {
      if (!storage) throw error;
    }
  } catch {
    return null;
  }
  memoryIdentity = identity;
  saved?.();
  return identity;
}
