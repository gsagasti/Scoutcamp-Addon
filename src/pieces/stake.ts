// The plan stake: first piece of every construction and the handle to cancel it
import type { Build } from "@/build";
import { Safe } from "@/helpers/safe";
import { Blocks } from "@/ids";
import type { LocalCell } from "@/world/dimensions";
import { Piece, type CellRead } from "@/pieces/piece";

export class StakePiece extends Piece {
  public readonly kind = "stake";

  constructor(cell: LocalCell) {
    super("stake", 1, [cell], { u: cell.u + 0.5, v: cell.v + 0.5, y: cell.y + 0.5 });
  }

  // Gives back the plan of whatever construction the stake started
  public override dropReturns(build: Build): void {
    const dim = build.dimension();
    if (dim) Safe.spawnItem(dim, build.layout.planItem, 1, build.frame.point(this.center));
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
