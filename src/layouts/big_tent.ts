// The big tent: the same platform, 7 cells long, on three arches (v = 0, 3, 6). Unlocked by finishing a small tent.
//
//   v=6  B T T B      far arch
//   v=3  B T T B      middle arch         the joists span the three beams; 7 rows of boards
//   v=0  B T T B      near arch
//        u0 u1 u2 u3
import { Entities, Items } from "../ids.js";
import { TentPiece } from "../pieces/tent.js";
import { DeckPx } from "../world/deck_cell.js";
import type { Dimensions } from "../world/dimensions.js";
import { ArchedPlatformLayout } from "./arched_platform.js";

export class BigTentLayout extends ArchedPlatformLayout {
  public readonly id = "big_tent";
  public readonly planItem = Items.BIG_TENT_PLAN;
  public readonly dims: Dimensions = {
    stake: { u: 1, v: -1, y: 0 },
    footprint: { uMin: 0, uMax: 3, vMin: 0, vMax: 6 },
    volume: { uMin: -1, uMax: 3, vMin: -1, vMax: 6, yMin: -1, yMax: 5 },
    corners: [
      { u: 0, v: 0 },
      { u: 3, v: 0 },
      { u: 0, v: 3 },
      { u: 3, v: 3 },
      { u: 0, v: 6 },
      { u: 3, v: 6 },
    ],
    ladder: { u: 0, v: -1, ys: [0, 1, 2] },
    deckY: 2,
    floorHeight: 2 + DeckPx.BOARD_TOP / 16,
    mobFreeRadius: 32,
  };
  public readonly tent = new TentPiece(this.dims, 10, Entities.BIG_TENT, Items.ROLLED_BIG_TENT);
  public readonly pieces = this.platformPieces([0, 3, 6]).concat(this.tent);
}
