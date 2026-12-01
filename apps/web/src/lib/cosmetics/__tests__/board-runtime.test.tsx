import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { GameBoard, BOARD_INSET } from "@/lib/game/game-board";
import { BoardCosmeticProvider } from "../board-provider";
import { getBoardAssets } from "../board-assets";
import { ThemeVariantOverride } from "@/lib/themes/theme-variant-provider";
import { ThemeAssetPicture } from "@/components/themes/theme-asset-picture";

const assets = getBoardAssets("celestial-board")!;

describe("board cosmetic runtime", () => {
  it("only resolves allowlisted asset families", () => {
    expect(getBoardAssets("unknown")).toBeNull();
    expect(getBoardAssets("__proto__")).toBeNull();
    expect(getBoardAssets("celestial-board", { developmentPreview: true })?.frame)
      .toBe("/api/dev/cosmetic-assets/frame");
  });

  it("isolates preview textures and frame from the active board and global CSS", () => {
    const originalRootStyle = document.documentElement.getAttribute("style");
    const view = render(<><GameBoard /><GameBoard boardAssets={assets} /></>);
    const boards = view.container.querySelectorAll("[data-board-cosmetic]");
    expect(boards[0].getAttribute("data-board-cosmetic")).toBe("default");
    expect((boards[0] as HTMLElement).style.getPropertyValue("--theme-board-tile-light")).toBe("");
    expect((boards[1] as HTMLElement).style.getPropertyValue("--theme-board-tile-light")).toContain(assets.light);
    expect(boards[0].querySelector("[data-cosmetic-frame]")).toBeNull();
    expect(boards[1].querySelector("img")).toHaveAttribute("src", `${assets.frame}.png`);
    expect(document.documentElement.getAttribute("style")).toBe(originalRootStyle);
    expect(view.container.querySelector("style")).toBeNull();
  });

  it("follows equipped context and allows an explicit free-board override", () => {
    const view = render(<BoardCosmeticProvider value={assets}><GameBoard /><GameBoard boardAssets={null} /></BoardCosmeticProvider>);
    const boards = view.container.querySelectorAll("[data-board-cosmetic]");
    expect(boards[0]).toHaveAttribute("data-board-cosmetic", "equipped");
    expect(boards[1]).toHaveAttribute("data-board-cosmetic", "default");
    view.rerender(<BoardCosmeticProvider value={null}><GameBoard /><GameBoard boardAssets={null} /></BoardCosmeticProvider>);
    expect(view.container.querySelector("[data-cosmetic-frame]")).toBeNull();
  });

  it("keeps every logical cell, overlay geometry and black orientation intact", () => {
    let overlayCenter: { leftPct: number; topPct: number } | undefined;
    const clicked: string[] = [];
    const view = render(<GameBoard boardAssets={assets} orientation="black" onCellClick={(_f, _r, square) => clicked.push(square)} renderOverlay={(geometry) => { overlayCenter = geometry.center(7, 1); return <span>Overlay</span>; }} />);
    const cells = view.getAllByRole("gridcell");
    expect(cells).toHaveLength(64);
    expect(cells[0]).toHaveAttribute("data-square", "h1");
    fireEvent.click(cells[0]);
    expect(clicked).toEqual(["h1"]);
    expect(overlayCenter).toEqual({ leftPct: 6.25, topPct: 6.25 });
    expect(view.getByRole("grid")).toHaveStyle({ top: `${BOARD_INSET.top}%`, left: `${BOARD_INSET.left}%` });
  });

  it("falls back to free board when the cosmetic frame cannot load", () => {
    const view = render(<GameBoard boardAssets={assets} />);
    fireEvent.error(view.container.querySelector("[data-cosmetic-frame] img")!);
    expect(view.container.querySelector("[data-board-cosmetic]")).toHaveAttribute("data-board-cosmetic", "default");
    expect(view.container.querySelector("[data-cosmetic-frame]")).toBeNull();
  });

  it.each(["default", "pro"] as const)("does not override piece assets or theme variant %s", (variant) => {
    const view = render(<ThemeVariantOverride variant={variant}><BoardCosmeticProvider value={assets}><GameBoard /><ThemeAssetPicture slot="board.piece.white.rook" alt="Rook" /></BoardCosmeticProvider></ThemeVariantOverride>);
    const piece = view.getByAltText("Rook");
    const piecePath = piece.getAttribute("src");
    expect(piecePath).not.toContain("cosmetics");
    expect(view.container.querySelector("[data-cosmetic-frame] img")).toHaveAttribute("src", `${assets.frame}.png`);
  });
});
