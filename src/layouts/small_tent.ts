// The small tent (spec section 4): a 4x4 platform on two arches, ladder on the left, stake in front.
//
//   v=3  B T T B      arco lejano         B = post tip with the beam notched in
//   v=2  . . . .                          T = beam
//   v=1  . . . .                          stake at (u=1, v=-1), ladder at (u=-1, v=0) from y=0 to y=2
//   v=0  B T T B      arco cercano
//        u0 u1 u2 u3
import { BeamPiece } from "../pieces/beam.js";
import { BoardPiece } from "../pieces/board.js";
import { HolePiece } from "../pieces/hole.js";
import { JoistPiece } from "../pieces/joist.js";
import { LadderPiece } from "../pieces/ladder.js";
import { LashPiece } from "../pieces/lash.js";
import { NailPiece } from "../pieces/nail.js";
import type { Piece } from "../pieces/piece.js";
import { PostPiece } from "../pieces/post.js";
import { StakePiece } from "../pieces/stake.js";
import { TentPiece } from "../pieces/tent.js";
import { DeckPx } from "../world/deck_cell.js";
import type { Dimensions } from "../world/dimensions.js";
import { Layout } from "./layout.js";

export class SmallTentLayout extends Layout {
  private static readonly DECK_Y = 2;
  public readonly id = "small_tent";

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
    ladder: { u: -1, v: 0, ys: [0, 1, 2] },
    deckY: SmallTentLayout.DECK_Y,
    floorHeight: SmallTentLayout.DECK_Y + DeckPx.BOARD_TOP / 16,
  };

  public readonly stake = new StakePiece(this.dims.stake);
  public readonly tent = new TentPiece(this.dims.floorHeight);
  public readonly pieces: readonly Piece[];

  constructor() {
    super();
    const { corners, footprint: fp, ladder } = this.dims;
    const pieces: Piece[] = [this.stake];
    corners.forEach((c, i) => pieces.push(new HolePiece(i, c)));
    corners.forEach((c, i) => pieces.push(new PostPiece(i, c, SmallTentLayout.DECK_Y, c.v === fp.vMin)));
    for (const v of [fp.vMin, fp.vMax]) pieces.push(new BeamPiece(v, fp.uMin, fp.uMax, SmallTentLayout.DECK_Y));
    corners.forEach((c, i) => pieces.push(new LashPiece(i, c, SmallTentLayout.DECK_Y)));
    pieces.push(
      new JoistPiece(0, "center", fp.vMin, fp.vMax, SmallTentLayout.DECK_Y),
      new JoistPiece(1, "offset", fp.vMin, fp.vMax, SmallTentLayout.DECK_Y),
      new JoistPiece(3, "center", fp.vMin, fp.vMax, SmallTentLayout.DECK_Y),
    );
    for (const y of ladder.ys) pieces.push(new LadderPiece(ladder.u, ladder.v, y));
    for (let v = fp.vMin; v <= fp.vMax; v++) for (const half of ["a", "b"] as const) pieces.push(new BoardPiece(v, half, fp.uMin, fp.uMax, SmallTentLayout.DECK_Y));
    for (let v = fp.vMin; v <= fp.vMax; v++) for (const half of ["a", "b"] as const) pieces.push(new NailPiece(v, half, fp.uMin, fp.uMax, SmallTentLayout.DECK_Y));
    pieces.push(this.tent);
    this.pieces = pieces;
  }
}
