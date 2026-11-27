// The plan stake: first piece of every construction and the handle to cancel it
import { Blocks, Items } from "../ids.js";
import type { LocalCell } from "../world/dimensions.js";
import { Piece, type CellRead } from "./piece.js";

export class StakePiece extends Piece {
  public readonly kind = "stake";
  public override readonly returns = Items.PLAN;

  constructor(cell: LocalCell) {
    super("stake", 1, [cell], { u: cell.u + 0.5, v: cell.v + 0.5, y: cell.y + 0.5 });
  }

  protected writeCell(r: CellRead): boolean {
    try {
      r.block.setType(Blocks.STAKE);
      return true;
    } catch {
      return false;
    }
  }

  protected eraseCell(r: CellRead): void {
    if (r.block.typeId === Blocks.STAKE) Piece.setAir(r.block);
  }

  protected cellIsIntact(r: CellRead): boolean {
    return r.block.typeId === Blocks.STAKE;
  }
}
