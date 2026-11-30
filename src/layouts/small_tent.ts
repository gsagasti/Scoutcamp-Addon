// The small tent (spec section 4): a 4x4 platform on two arches; ladder and stake in front, where the tent opens.
//
//   v=3  B T T B      far arch            B = post tip with the beam notched in, T = beam
//   v=2  . . . .
//   v=1  . . . .                          ladder at (u=0, v=-1) from y=0 to y=2, stake at (u=1, v=-1)
//   v=0  B T T B      near arch
//   v=-1 L S . .
//        u0 u1 u2 u3
import { Entities, Items } from "../ids.js";
import { TentPiece } from "../pieces/tent.js";
import { DeckPx } from "../world/deck_cell.js";
import type { Dimensions } from "../world/dimensions.js";
import { ArchedPlatformLayout } from "./arched_platform.js";

export class SmallTentLayout extends ArchedPlatformLayout {
  public readonly id = "small_tent";
  public readonly planItem = Items.TENT_PLAN;
  public readonly dims: Dimensions = {
    stake: { u: 1, v: -1, y: 0 },
    footprint: { uMin: 0, uMax: 3, vMin: 0, vMax: 3 },
    volume: { uMin: -1, uMax: 3, vMin: -1, vMax: 3, yMin: -1, yMax: 5 },
    corners: [
      { u: 0, v: 0 },
      { u: 3, v: 0 },
      { u: 0, v: 3 },
      { u: 3, v: 3 },
    ],
    ladder: { u: 0, v: -1, ys: [0, 1, 2] },
    deckY: 2,
    floorHeight: 2 + DeckPx.BOARD_TOP / 16,
    mobFreeRadius: 24,
  };
  public readonly tent = new TentPiece(this.dims, 10, Entities.TENT, Items.ROLLED_TENT);
  public readonly pieces = this.platformPieces([0, 3]).concat(this.tent);
}
