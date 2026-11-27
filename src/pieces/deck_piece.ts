// A piece that lives (at least partly) in the platform layer and contributes states to scoutcamp:deck cells
import type { Build } from "../build.js";
import { DeckCell, type DeckContribution } from "../world/deck_cell.js";
import type { LocalCell } from "../world/dimensions.js";
import { Piece, type CellRead } from "./piece.js";

export abstract class DeckPiece extends Piece {
  constructor(
    id: string,
    step: number,
    cells: readonly LocalCell[],
    center: LocalCell,
    public readonly deck: DeckContribution,
  ) {
    super(id, step, cells, center);
  }

  protected deckCell(r: CellRead, build: Build): DeckCell | undefined {
    return DeckCell.fromBlock(r.block, build.data.facing);
  }

  protected override cellIsFree(r: CellRead, build: Build): boolean {
    const cell = this.deckCell(r, build);
    if (cell) return !cell.has(this.deck); // sharing a deck block is fine unless this piece is already in it
    return Piece.isFree(r.block);
  }

  protected writeCell(r: CellRead, build: Build): boolean {
    const cell = this.deckCell(r, build) ?? DeckCell.empty(build.data.facing);
    return cell.add(this.deck).applyTo(r.block);
  }

  protected eraseCell(r: CellRead, build: Build): void {
    const cell = this.deckCell(r, build);
    if (cell) cell.remove(this.deck).applyTo(r.block);
  }

  protected cellIsIntact(r: CellRead, build: Build): boolean {
    const cell = this.deckCell(r, build);
    return cell !== undefined && cell.has(this.deck);
  }
}
