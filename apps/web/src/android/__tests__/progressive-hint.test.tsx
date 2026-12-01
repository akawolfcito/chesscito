import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "@/lib/content/messages/en";
import es from "@/lib/content/messages/es";
import { HintAuthorizationProvider } from "@/lib/hints/authorization-context";
import { ProgressiveHint } from "../progressive-hint";
import { HINT_CUE_MS } from "../hint-motion";

vi.mock("@/components/themes/theme-asset-picture", () => ({ ThemeAssetPicture: () => null }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const origin = { file: 4, rank: 1 };
const destination = { file: 4, rank: 7 };
const moved = { file: 5, rank: 1 };
type Outcome = "earned" | "dismissed" | "unavailable" | "busy";

function setup(locale: "en" | "es" = "en") {
  const onReveal = vi.fn();
  const authorize = vi.fn(async (_isCurrent?: () => boolean): Promise<Outcome> => "earned");
  const labels = locale === "es" ? { hint: "Pista", ad: "Ver anuncio", cancel: "Cancelar" }
    : { hint: "Hint", ad: "Watch ad", cancel: "Cancel" };
  const view = (changes: Partial<React.ComponentProps<typeof ProgressiveHint>> = {}) => (
    <NextIntlClientProvider locale={locale} messages={locale === "es" ? es : en} timeZone="UTC">
      <HintAuthorizationProvider value={{ requiresAd: true, authorize }}>
        <ProgressiveHint piece="rook" position={origin} recommendation={destination} onReveal={onReveal} {...changes} />
      </HintAuthorizationProvider>
    </NextIntlClientProvider>
  );
  const { rerender, unmount } = render(view());
  const dialog = () => within(screen.getByRole("dialog"));
  const pin = () => screen.getByRole("button", { name: labels.hint });
  return {
    onReveal, authorize, labels, unmount,
    update: (changes: Parameters<typeof view>[0]) => rerender(view(changes)),
    pin,
    advance: () => fireEvent.click(pin()),
    confirm: () => fireEvent.click(dialog().getByRole("button", { name: labels.ad })),
    cancel: () => fireEvent.click(dialog().getByRole("button", { name: labels.cancel })),
    status: () => screen.getByRole("status", { hidden: true, name: "" }),
  };
}

it("cycles three cues from one reward and resets on a new position", async () => {
  const hint = setup();
  const ring = () => hint.pin().querySelector(".progressive-hint-pack-ring");
  const lit = () => ring()?.querySelectorAll('[data-lit="true"]').length;
  expect(ring()).toBeNull();
  hint.advance();
  expect(hint.authorize).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog")).toHaveTextContent(/three hints/i);
  await act(async () => hint.confirm());
  expect(hint.status()).toHaveTextContent("Tap your piece first");
  expect(hint.onReveal).toHaveBeenLastCalledWith({ stage: "path", origin });
  expect(hint.pin()).toHaveAccessibleDescription("Hint 1 of 3: origin");
  expect(lit()).toBe(1);
  await tick(HINT_CUE_MS.path);
  expect(hint.onReveal).toHaveBeenLastCalledWith(null);
  expect(hint.onReveal).toHaveBeenCalledTimes(2);
  expect(lit()).toBe(1);

  hint.advance();
  expect(hint.onReveal).toHaveBeenLastCalledWith({ stage: "target", destination });
  expect(hint.pin()).toHaveAccessibleDescription("Hint 2 of 3: destination");
  expect(lit()).toBe(2);

  hint.advance();
  expect(hint.onReveal).toHaveBeenLastCalledWith({ stage: "move", origin, destination, piece: "rook" });
  expect(hint.pin()).toHaveAccessibleDescription("Hint 3 of 3: move");
  expect(lit()).toBe(3);

  hint.advance();
  expect(hint.onReveal).toHaveBeenLastCalledWith({ stage: "path", origin });
  expect(lit()).toBe(1);
  expect(hint.authorize).toHaveBeenCalledOnce();
  expect(screen.getAllByRole("button")).toHaveLength(1);

  hint.update({ position: moved, recommendation: origin });
  expect(hint.status()).toBeEmptyDOMElement();
  expect(hint.onReveal).toHaveBeenLastCalledWith(null);
  expect(ring()).toBeNull();
  hint.advance();
  expect(screen.getByRole("dialog")).toBeVisible();
});

it("discards the current stage on movement and keeps the Spanish labels", async () => {
  const hint = setup("es");
  hint.advance();
  expect(screen.getByRole("dialog")).toHaveTextContent(/tres pistas/i);
  await act(async () => hint.confirm());
  expect(hint.status()).toHaveTextContent("Toca tu pieza primero");
  expect(hint.pin()).toHaveAccessibleDescription("Pista 1 de 3: origen");
  hint.update({ position: moved, recommendation: origin });
  await tick(8000);
  expect(hint.onReveal.mock.calls).not.toContainEqual([{ stage: "target", destination }]);
  expect(hint.pin().querySelector(".progressive-hint-pack-ring")).toBeNull();
  hint.advance();
  expect(screen.getByRole("dialog")).toBeVisible();
});

it("honors cancellation and denial in Spanish and never shows a legal square before earning", async () => {
  const hint = setup("es");
  hint.advance();
  hint.cancel();
  expect(hint.authorize).not.toHaveBeenCalled();
  for (const outcome of ["dismissed", "unavailable"] as const) {
    hint.authorize.mockResolvedValueOnce(outcome);
    hint.advance();
    await act(async () => hint.confirm());
    expect(screen.queryByText(/torre/i)).not.toBeInTheDocument();
    expect(hint.onReveal).not.toHaveBeenCalled();
  }
});

it("offers no ad without actionable guidance", () => {
  const hint = setup();
  hint.update({ recommendation: null });
  expect(hint.pin()).toBeDisabled();
  hint.update({ conceptualOnly: true });
  expect(hint.pin()).toBeDisabled();
  expect(hint.authorize).not.toHaveBeenCalled();
});

it("ignores a reward from a position that changed while the ad was open", async () => {
  const hint = setup();
  let grant!: (outcome: Outcome) => void;
  hint.authorize.mockImplementationOnce(() => new Promise((resolve) => { grant = resolve; }));
  hint.advance();
  hint.confirm();
  expect(hint.pin()).toBeDisabled();
  hint.update({ position: moved, recommendation: origin });
  await act(async () => grant("earned"));
  expect(hint.status()).toBeEmptyDOMElement();
  expect(hint.onReveal.mock.calls.every(([square]) => square === null)).toBe(true);
});

it("expires the Spanish notice after three seconds and allows manual dismissal", async () => {
  const hint = setup("es");
  const message = "No hay anuncios disponibles en este momento.";
  hint.authorize.mockResolvedValue("unavailable");
  hint.advance();
  await act(async () => hint.confirm());
  expect(screen.getByText(message)).toBeVisible();
  await tick(2999);
  expect(screen.getByText(message)).toBeVisible();
  await tick(1);
  expect(screen.queryByText(message)).not.toBeInTheDocument();
  hint.advance();
  await act(async () => hint.confirm());
  fireEvent.click(screen.getByRole("button", { name: "Cerrar aviso" }));
  expect(screen.queryByText(message)).not.toBeInTheDocument();
});

it("cancels the remaining cue timers when dismissed by navigation", async () => {
  const hint = setup();
  hint.advance();
  await act(async () => hint.confirm());
  hint.unmount();
  expect(hint.onReveal).toHaveBeenLastCalledWith(null);
  hint.onReveal.mockClear();
  await tick(6000);
  expect(hint.onReveal).not.toHaveBeenCalled();
});

it("ignores a late unavailable result after navigation", async () => {
  const hint = setup();
  let finish!: (outcome: Outcome) => void;
  hint.authorize.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  hint.advance();
  hint.confirm();
  const isCurrent = hint.authorize.mock.calls[0]?.[0];
  hint.unmount();
  expect(isCurrent?.()).toBe(false);
  await act(async () => finish("unavailable"));
  expect(screen.queryByText(/No ad is available/)).not.toBeInTheDocument();
});
