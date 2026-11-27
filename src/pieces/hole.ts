// A hole the player digs. "Placed" when the ground cell is air (or already holds this build's post).
import type { Build } from "../build.js";
import { Blocks } from "../ids.js";
import { Piece, type CellRead } from "./piece.js";

export class HolePiece extends Piece {
  public readonly kind = "hole";
  public override readonly countedFromWorld = true;

  constructor(index: number, corner: { u: number; v: number }) {
    super(`hole_${index}`, 2, [{ u: corner.u, v: corner.v, y: -1 }], { u: corner.u + 0.5, v: corner.v + 0.5, y: -0.5 });
  }

  // Debug skip: the ground block goes away whatever it is
  public override force(build: Build): boolean {
    return this.write(build);
  }

  protected writeCell(r: CellRead): boolean {
    return Piece.setAir(r.block);
  }

  protected eraseCell(): void {} // a hole is not filled back in

  protected cellIsIntact(r: CellRead): boolean {
    return r.block.isAir || r.block.typeId === Blocks.POST;
  }
}
