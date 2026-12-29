import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { UploadControl } from "../upload-control";

function undoWith(mirrored: object) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, mirrored }) })),
  );
  render(
    <UploadControl themeId="candy-forest" slotKey="coach.ask-icon" variant="default" mode="asset" hasBackup />,
  );
  fireEvent.click(screen.getByRole("button", { name: /undo/i }));
}

beforeEach(() => refresh.mockClear());
afterEach(() => vi.unstubAllGlobals());

describe("landing copy report", () => {
  it("confirms the landing changed too and refreshes the lists", async () => {
    undoWith({ ok: true, files: [] });
    expect(await screen.findByText(/also updated on the landing/i)).toBeTruthy();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps a failed landing copy on screen", async () => {
    undoWith({ ok: false, error: "disk full" });
    expect(await screen.findByText(/landing still has the old image/i)).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });
});
