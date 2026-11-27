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
  public static readonly HEIGHT = 3; // ridge above the floor, in blocks

  constructor(private readonly floorHeight: number) {
    super("tent", 10, [], { u: 0, v: 0, y: floorHeight + 1 });
  }

  public ridge(build: Build): Vector3 {
    return build.frame.platformCenter(this.floorHeight + TentPiece.HEIGHT);
  }

  // The model's ridge runs along its z axis; the build's forward yaw would align it with v, and we want it
  // along u so the open ends face the ladder side: hence the extra 90 degrees.
  public yaw(build: Build): number {
    return Frame.yawOf(build.data.facing) + 90;
  }

  public override canPlace(build: Build): PlaceResult {
    const dim = build.dimension();
    if (!dim || !Safe.block(dim, this.ridge(build))) return "unreadable";
    return this.isIntact(build) ? "blocked" : "ok";
  }

  public override write(build: Build): boolean {
    const dim = build.dimension();
    if (!dim) return false;
    const yaw = this.yaw(build);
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
    const id = build.data.tentEntity;
    const entity = id ? Safe.entity(id) : undefined;
    if (entity) {
      try {
        entity.remove();
      } catch {
        // gone already
      }
    }
    build.data.tentEntity = undefined;
    const stake = build.layout.stake;
    if (stake.canPlace(build) === "ok") stake.write(build); // disassembly goes back through the steps
    return true;
  }

  public override isIntact(build: Build): boolean {
    const id = build.data.tentEntity;
    if (!id) return false;
    const e = Safe.entity(id);
    return e !== undefined && e.typeId === Entities.TENT;
  }

  public override dropReturns(build: Build): void {
    const dim = build.dimension();
    if (dim) Safe.spawnItem(dim, Items.ROLLED_TENT, 1, build.frame.platformCenter(this.floorHeight + 1));
  }

  protected writeCell(): boolean {
    return true;
  }
  protected eraseCell(): void {
    // no cells
  }
  protected cellIsIntact(): boolean {
    return true;
  }
}
