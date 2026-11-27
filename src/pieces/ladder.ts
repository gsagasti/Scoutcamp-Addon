// A vanilla ladder the player places against a post. Counted from the world.
import { BlockPermutation } from "@minecraft/server";
import type { Build } from "../build.js";
import { Blocks, Items } from "../ids.js";
import type { Facing } from "../world/frame.js";
import { Piece, type CellRead } from "./piece.js";

export class LadderPiece extends Piece {
  public readonly kind = "ladder";
  public override readonly consumes = Items.LADDER;
  public override readonly returns = Items.LADDER;
  public override readonly countedFromWorld = true;

  constructor(u: number, v: number, y: number) {
    super(`ladder_${y}`, 7, [{ u, v, y }], { u: u + 0.5, v: v + 0.5, y: y + 0.5 });
  }

  // Vanilla ladder state facing_direction: 2 north, 3 south, 4 west, 5 east = the direction its front faces.
  // The ladder leans on the post at +u, so it faces -u.
  public static facingDirection(facing: Facing): number {
    switch (facing) {
      case "north":
        return 4;
      case "east":
        return 2;
      case "south":
        return 5;
      case "west":
        return 3;
    }
  }

  protected writeCell(r: CellRead, build: Build): boolean {
    try {
      r.block.setPermutation(BlockPermutation.resolve(Blocks.LADDER, { facing_direction: LadderPiece.facingDirection(build.data.facing) }));
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] ladder: ${String(e)}`);
      return false;
    }
  }

  protected eraseCell(r: CellRead): void {
    if (r.block.typeId === Blocks.LADDER) Piece.setAir(r.block);
  }

  protected cellIsIntact(r: CellRead): boolean {
    return r.block.typeId === Blocks.LADDER;
  }
}
