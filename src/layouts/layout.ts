// A construction: its measurements and its pieces in build order. One subclass per construction.
import type { Piece } from "../pieces/piece.js";
import type { StakePiece } from "../pieces/stake.js";
import type { TentPiece } from "../pieces/tent.js";
import type { Dimensions } from "../world/dimensions.js";

export abstract class Layout {
  public abstract readonly id: string; // also the prefix of its text keys: scoutcamp.<id>.step.<n>
  public abstract readonly planItem: string; // the plan item that starts this construction
  public abstract readonly dims: Dimensions;
  public abstract readonly pieces: readonly Piece[];
  public abstract readonly stake: StakePiece;
  public abstract readonly tent: TentPiece | undefined; // constructions without a tent (a table, a grill) leave it undefined

  public get stepCount(): number {
    return Math.max(...this.pieces.map((p) => p.step));
  }

  public byId(id: string): Piece | undefined {
    return this.pieces.find((p) => p.id === id);
  }

  public ofStep(step: number): Piece[] {
    return this.pieces.filter((p) => p.step === step);
  }

  // The item the player must hold in a step (undefined for steps checked against the world, like holes)
  public stepItem(step: number): string | undefined {
    return this.ofStep(step)[0]?.heldItem;
  }

  // Bill of materials: every item the pieces consume, with how many (nails per board, not per nail piece), and
  // one of each tool
  public materials(): Map<string, number> {
    const out = new Map<string, number>();
    for (const p of this.pieces) {
      if (p.consumes) out.set(p.consumes, (out.get(p.consumes) ?? 0) + p.unitsConsumed);
      if (p.tool && !out.has(p.tool)) out.set(p.tool, 1);
    }
    return out;
  }
}
