type ProgressStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

let deviceStorage: ProgressStorage | undefined;

export function setProgressStorage(storage: ProgressStorage): void {
  deviceStorage = storage;
}

export function getProgressItem(key: string): string | null {
  return (deviceStorage ?? localStorage).getItem(key);
}

export function setProgressItem(key: string, value: string): void {
  (deviceStorage ?? localStorage).setItem(key, value);
}

export function removeProgressItem(key: string): void {
  (deviceStorage ?? localStorage).removeItem(key);
}
