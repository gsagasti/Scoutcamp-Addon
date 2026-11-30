// Shared by every construction that stands on an elevated platform of arches: holes, posts, beams, lashings,
// joists, ladders, boards and nails, in the nine steps of spec section 4. Subclasses add what goes on top.
import { Vec } from "../helpers/vec.js";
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
import { Layout } from "./layout.js";

export abstract class ArchedPlatformLayout extends Layout {
  public readonly stake = new StakePiece({ u: 1, v: -1, y: 0 });

  // archRows: the v of each arch (beam row). Posts of the first arch are notched toward -v, the others toward +v.
  protected platformPieces(archRows: readonly number[]): Piece[] {
    const { corners, footprint: fp, ladder, deckY } = this.dims;
    const rows = Vec.range(fp.vMin, fp.vMax);
    const halves = ["a", "b"] as const;
    return [
      this.stake,
      ...corners.map((c, i) => new HolePiece(i, c)),
      ...corners.map((c, i) => new PostPiece(i, c, deckY, c.v === fp.vMin)),
      ...archRows.map((v) => new BeamPiece(v, fp.uMin, fp.uMax, deckY)),
      ...corners.map((c, i) => new LashPiece(i, c, deckY)),
      new JoistPiece(0, "center", fp.vMin, fp.vMax, deckY),
      new JoistPiece(1, "offset", fp.vMin, fp.vMax, deckY),
      new JoistPiece(3, "center", fp.vMin, fp.vMax, deckY),
      ...ladder.ys.map((y) => new LadderPiece(ladder.u, ladder.v, y)),
      ...rows.flatMap((v) => halves.map((h) => new BoardPiece(v, h, fp.uMin, fp.uMax, deckY))),
      ...rows.flatMap((v) => halves.map((h) => new NailPiece(v, h, fp.uMin, fp.uMax, deckY))),
    ];
  }
}
