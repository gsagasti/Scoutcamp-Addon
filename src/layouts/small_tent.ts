// The small tent (spec section 4): a 4x4 platform on two arches, ladder on the left, stake in front.
//
//   v=3  B T T B      far arch            B = post tip with the beam notched in, T = beam
//   v=2  . . . .
//   v=1  . . . .                          stake at (u=1, v=-1), ladder at (u=-1, v=0) from y=0 to y=2
//   v=0  B T T B      near arch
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
    deckY: 2,
    floorHeight: 2 + DeckPx.BOARD_TOP / 16,
  };
  public readonly stake = new StakePiece(this.dims.stake);
  public readonly tent = new TentPiece(this.dims.floorHeight);
  public readonly pieces: readonly Piece[];

  constructor() {
    super();
    const { corners, footprint: fp, ladder, deckY } = this.dims;
    const halves = ["a", "b"] as const;
    this.pieces = [
      this.stake,
      ...corners.map((c, i) => new HolePiece(i, c)),
      ...corners.map((c, i) => new PostPiece(i, c, deckY, c.v === fp.vMin)),
      ...[fp.vMin, fp.vMax].map((v) => new BeamPiece(v, fp.uMin, fp.uMax, deckY)),
      ...corners.map((c, i) => new LashPiece(i, c, deckY)),
      new JoistPiece(0, "center", fp.vMin, fp.vMax, deckY),
      new JoistPiece(1, "offset", fp.vMin, fp.vMax, deckY),
      new JoistPiece(3, "center", fp.vMin, fp.vMax, deckY),
      ...ladder.ys.map((y) => new LadderPiece(ladder.u, ladder.v, y)),
      ...[0, 1, 2, 3].flatMap((v) => halves.map((h) => new BoardPiece(v, h, fp.uMin, fp.uMax, deckY))),
      ...[0, 1, 2, 3].flatMap((v) => halves.map((h) => new NailPiece(v, h, fp.uMin, fp.uMax, deckY))),
      this.tent,
    ];
  }
}
