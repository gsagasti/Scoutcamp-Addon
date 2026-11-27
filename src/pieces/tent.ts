// The tent: an entity on the finished platform. While it stands the stake is taken off the ground.
import type { Vector3 } from "@minecraft/server";
import type { Build } from "../build.js";
import { Safe } from "../helpers/safe.js";
import { Entities, Items } from "../ids.js";
import { Frame } from "../world/frame.js";
import { Piece, type PlaceResult } from "./piece.js";

export class TentPiece extends Piece {
  public readonly kind = "tent";
  public override readonly consumes = Items.ROLLED_TENT;
  public override readonly returns = Items.ROLLED_TENT;

  constructor(private readonly floorHeight: number) {
    super("tent", 10, [], { u: 0, v: 0, y: floorHeight + 1 });
  }

  // The entity sits at the ridge, 3 blocks above the floor, so its small hitbox never covers the bed or the boards
  public ridge(build: Build): Vector3 {
    return build.frame.platformCenter(this.floorHeight + 3);
  }

  public override canPlace(build: Build): PlaceResult {
    const dim = build.dimension();
    if (!dim || !Safe.block(dim, this.ridge(build))) return "unreadable";
    return this.isIntact(build) ? "blocked" : "ok";
  }

  public override write(build: Build): boolean {
    const dim = build.dimension();
    if (!dim) return false;
    // The model's ridge runs along its z axis; +90 turns it along u so the open ends face the ladder side
    const yaw = Frame.yawOf(build.data.facing) + 90;
    try {
      const entity = dim.spawnEntity(Entities.TENT, this.ridge(build), { initialRotation: yaw });
      entity.setRotation({ x: 0, y: yaw });
      build.data.tentEntity = entity.id;
    } catch (e) {
      console.warn(`[scoutcamp] spawn tent: ${String(e)}`);
      return false;
    }
    build.layout.stake.erase(build); // the stake has done its job; it is still recorded as placed
    return true;
  }

  public override erase(build: Build): boolean {
    try {
      if (build.data.tentEntity) Safe.entity(build.data.tentEntity)?.remove();
    } catch {
      // gone already
    }
    build.data.tentEntity = undefined;
    if (build.layout.stake.canPlace(build) === "ok") build.layout.stake.write(build); // disassembly goes back through the steps
    return true;
  }

  public override isIntact(build: Build): boolean {
    return build.data.tentEntity !== undefined && Safe.entity(build.data.tentEntity)?.typeId === Entities.TENT;
  }

  public override dropReturns(build: Build): void {
    const dim = build.dimension();
    if (dim) Safe.spawnItem(dim, Items.ROLLED_TENT, 1, build.frame.platformCenter(this.floorHeight + 1));
  }

  protected writeCell(): boolean {
    return true;
  }

  protected eraseCell(): void {}

  protected cellIsIntact(): boolean {
    return true;
  }
}
