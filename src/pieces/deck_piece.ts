// A piece that lives in the platform layer and contributes states to scoutcamp:deck cells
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

  // Sharing a deck block is fine unless this piece is already in it
  protected override cellIsFree(r: CellRead, build: Build): boolean {
    const cell = DeckCell.fromBlock(r.block, build.data.facing);
    return cell ? !cell.has(this.deck) : Piece.isFree(r.block);
  }

  protected writeCell(r: CellRead, build: Build): boolean {
    return (DeckCell.fromBlock(r.block, build.data.facing) ?? DeckCell.empty(build.data.facing)).add(this.deck).applyTo(r.block);
  }

  protected eraseCell(r: CellRead, build: Build): void {
    DeckCell.fromBlock(r.block, build.data.facing)?.remove(this.deck).applyTo(r.block);
  }

  protected cellIsIntact(r: CellRead, build: Build): boolean {
    return DeckCell.fromBlock(r.block, build.data.facing)?.has(this.deck) === true;
  }
}
