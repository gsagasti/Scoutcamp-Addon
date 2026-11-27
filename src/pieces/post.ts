// A post: scoutcamp:post blocks from the hole up to below the deck, plus the notched tip in the deck cell
import { BlockPermutation } from "@minecraft/server";
import type { Build } from "../build.js";
import { Vec } from "../helpers/vec.js";
import { Blocks, BlockStates } from "../ids.js";
import { LogPiece } from "./log_piece.js";
import { Piece, type CellRead } from "./piece.js";

export class PostPiece extends LogPiece {
  public readonly kind = "post";

  constructor(
    index: number,
    corner: { u: number; v: number },
    private readonly deckY: number,
    notchFacesLowV: boolean, // the half-lap notch faces away from the platform
  ) {
    super(
      `post_${index}`,
      3,
      Vec.range(-1, deckY).map((y) => ({ u: corner.u, v: corner.v, y })),
      { u: corner.u + 0.5, v: corner.v + 0.5, y: (deckY - 1) / 2 },
      { joint: notchFacesLowV ? "vneg" : "vpos" },
    );
  }

  protected get dropYawOffset(): number {
    return 0;
  }

  private isTrunk(r: CellRead): boolean {
    return r.local.y < this.deckY;
  }

  protected override cellIsFree(r: CellRead, build: Build): boolean {
    return this.isTrunk(r) ? Piece.isFree(r.block) : super.cellIsFree(r, build);
  }

  protected override writeCell(r: CellRead, build: Build): boolean {
    if (!this.isTrunk(r)) return super.writeCell(r, build);
    try {
      r.block.setPermutation(BlockPermutation.resolve(Blocks.POST, { [BlockStates.PART]: r.local.y < 0 ? "buried" : "middle" }));
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] post permutation: ${String(e)}`);
      return false;
    }
  }

  protected override eraseCell(r: CellRead, build: Build): void {
    if (!this.isTrunk(r)) super.eraseCell(r, build);
    else if (r.block.typeId === Blocks.POST) Piece.setAir(r.block);
  }

  protected override cellIsIntact(r: CellRead, build: Build): boolean {
    return this.isTrunk(r) ? r.block.typeId === Blocks.POST : super.cellIsIntact(r, build);
  }
}
