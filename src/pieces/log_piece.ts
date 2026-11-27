// A piece made from a long log: consumed from the carried log, and returned to the ground as a ground_log entity
import type { Build } from "../build.js";
import { Items } from "../ids.js";
import { carry } from "../systems/carry.js";
import { Frame } from "../world/frame.js";
import { DeckPiece } from "./deck_piece.js";

export abstract class LogPiece extends DeckPiece {
  public override readonly consumes = Items.LONG_LOG;
  public override readonly returns = Items.LONG_LOG;

  // How the returned log lies on the ground, relative to the build's forward direction
  protected abstract get dropYawOffset(): number;

  public override dropReturns(build: Build): void {
    const dim = build.dimension();
    if (!dim) return;
    const at = build.frame.point(this.center);
    carry.spawnGroundLog(dim, { x: at.x, y: Math.floor(at.y) + 0.1, z: at.z }, Frame.yawOf(build.data.facing) + this.dropYawOffset);
  }
}
