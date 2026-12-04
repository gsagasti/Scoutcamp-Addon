import { Entities, Items } from "@/ids";
import { TentPiece } from "@/pieces";
import { DeckPx } from "@/world/deck_cell";
import type { Dimensions } from "@/world/dimensions";
import { ArchedPlatformLayout } from "@/layouts/arched_platform";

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
