import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import { AndroidHintButton } from "../android-hint-button";
import en from "@/lib/content/messages/en";
import es from "@/lib/content/messages/es";
import { HintAuthorizationProvider } from "@/lib/hints/authorization-context";
import type { BoardPosition } from "@/lib/game/types";

vi.mock("@/components/themes/theme-asset-picture", () => ({
  ThemeAssetPicture: () => null,
}));

const HINT: BoardPosition = { file: 1, rank: 2 };

function mountHint(locale: "en" | "es" = "en", firstStep: BoardPosition | null = HINT) {
  const authorize = vi.fn(async (): Promise<"earned" | "dismissed"> => "dismissed");
  const onReveal = vi.fn<(square: BoardPosition | null) => void>();
  const view = (step: BoardPosition | null) => (
    <NextIntlClientProvider locale={locale} messages={locale === "es" ? es : en} timeZone="UTC">
      <HintAuthorizationProvider value={{ requiresAd: true, authorize }}>
        <AndroidHintButton firstStep={step} onReveal={onReveal} />
      </HintAuthorizationProvider>
    </NextIntlClientProvider>
  );
  const { rerender } = render(view(firstStep));
  return { authorize, onReveal, updateStep: (step: BoardPosition | null) => rerender(view(step)) };
}

describe("AndroidHintButton", () => {
  it("puts both layers above the dock and exposes localized cancel and confirm", () => {
    const { authorize } = mountHint("es");
    fireEvent.click(screen.getByRole("button", { name: "Pista" }));
    const dialog = screen.getByRole("dialog", { name: "Pista" });

    expect(dialog.className).toContain("z-[70]");
    expect(dialog.previousElementSibling?.className).toContain("z-[70]");
    expect(dialog).toHaveAccessibleDescription("Mira un anuncio para revelar la siguiente jugada.");
    const confirmation = screen.getByRole("button", { name: "Ver anuncio" });
    expect(confirmation).toBeVisible();
    expect(confirmation).toHaveAttribute("data-component", "principal-button");
    expect(dialog.previousElementSibling).toHaveClass("candy-modal-scrim");
    expect(authorize).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(authorize).not.toHaveBeenCalled();
  });

  it("only requests an ad after explicit confirmation and never reveals from dismissal", async () => {
    const { authorize, onReveal } = mountHint();
    fireEvent.click(screen.getByRole("button", { name: "Hint" }));
    expect(authorize).not.toHaveBeenCalled();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Watch ad" })));
    expect(authorize).toHaveBeenCalledOnce();
    expect(onReveal).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the hint unavailable when there is no legal first step", () => {
    const { authorize } = mountHint("en", null);
    const pin = screen.getByRole("button", { name: "Hint unavailable" });
    expect(pin).toBeDisabled();
    fireEvent.click(pin);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(authorize).not.toHaveBeenCalled();
  });

  it("ignores a reward once the exercise changes", async () => {
    const { authorize, onReveal, updateStep } = mountHint();
    let earn: (outcome: "earned") => void = () => {};
    authorize.mockReturnValueOnce(new Promise((resolve) => { earn = resolve; }));

    fireEvent.click(screen.getByRole("button", { name: "Hint" }));
    fireEvent.click(screen.getByRole("button", { name: "Watch ad" }));
    updateStep({ file: 3, rank: 5 });
    await act(async () => earn("earned"));

    expect(onReveal).not.toHaveBeenCalledWith(HINT);
    expect(onReveal.mock.calls.every(([square]) => square === null)).toBe(true);
  });
});
