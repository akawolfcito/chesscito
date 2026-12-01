// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { detectAndroidLocale } from "./locale";

describe("Android local identity", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it("restores the same UUID and convenient nickname on the next launch", async () => {
    const current = await import("./identity");
    const { id } = current.getAndroidIdentity();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await current.saveAndroidNickname("  Practice Rook ")).toEqual({ id, nickname: "Practice Rook" });
    vi.resetModules();
    expect((await import("./identity")).getAndroidIdentity()).toEqual({ id, nickname: "Practice Rook" });
  });

  it("does not overwrite a durable identity with an invalid nickname", async () => {
    const current = await import("./identity");
    const original = current.getAndroidIdentity();
    expect(await current.saveAndroidNickname("admin")).toBeNull();
    vi.resetModules();
    expect((await import("./identity")).getAndroidIdentity()).toEqual(original);
  });

  it("keeps a stable guest within the running session if local storage is blocked", async () => {
    const unavailable = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage unavailable");
    });
    try {
      const current = await import("./identity");
      const identity = current.getAndroidIdentity();
      expect(current.getAndroidIdentity()).toEqual(identity);
      expect(await current.saveAndroidNickname("Practice Rook")).toBeNull();
    } finally {
      unavailable.mockRestore();
    }
  });
});

describe("Android locale selection", () => {
  it("uses the remembered choice first and finds the first supported device language", () => {
    expect(detectAndroidLocale(["es-CO", "en-US"], "en")).toBe("en");
    expect(detectAndroidLocale(["fr-FR", "es-MX", "en-US"], "invalid")).toBe("es");
    expect(detectAndroidLocale(["fr-FR"])).toBe("en");
  });
});
