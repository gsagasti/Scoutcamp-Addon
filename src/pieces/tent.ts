// The tent: an entity on the finished platform. While it stands the stake is taken off the ground.
import type { Vector3 } from "@minecraft/server";
import type { Build } from "@/build";
import { Safe } from "@/helpers/safe";
import type { Dimensions, LocalBox } from "@/world/dimensions";
import { Frame } from "@/world/frame";
import { Piece, type PlaceResult } from "@/pieces/piece";

export class TentPiece extends Piece {
  public readonly kind = "tent";
  public override readonly needsAim = false;
  public override readonly returns: string;

  // rolledItem: the item that is used up when the tent goes up and comes back when it is taken down
  constructor(
    private readonly dims: Dimensions,
    step: number,
    public readonly entityId: string,
    public override readonly consumes: string,
  ) {
    const f = dims.footprint;
    super("tent", step, [], { u: (f.uMin + f.uMax + 1) / 2, v: (f.vMin + f.vMax + 1) / 2, y: dims.floorHeight + 1 });
    this.returns = consumes;
  }

  // The entity sits at the ridge, 3 blocks above the floor, so its small hitbox never covers the bed or the boards
  public ridge(build: Build): Vector3 {
    return build.frame.platformCenter(this.dims.floorHeight + 3);
  }

  // No cells: the marks outline the floor instead
  public override outline(): LocalBox {
    const f = this.dims.footprint;
    return { uMin: f.uMin, uMax: f.uMax + 1, vMin: f.vMin, vMax: f.vMax + 1, yMin: this.dims.floorHeight, yMax: this.dims.floorHeight };
  }

  public override canPlace(build: Build): PlaceResult {
    const dim = build.dimension();
    if (!dim || !Safe.block(dim, this.ridge(build))) return "unreadable";
    return this.isIntact(build) ? "blocked" : "ok";
  }

  public override write(build: Build): boolean {
    const dim = build.dimension();
    if (!dim) return false;
    // The model's ridge runs along its z axis = local v: the open ends face the front (stake and ladder) and the back
    const yaw = Frame.yawOf(build.data.facing);
    try {
      // A tent already standing at the ridge (its saved id went stale) is taken over instead of doubled
      const standing = dim.getEntities({ type: this.entityId, location: this.ridge(build), maxDistance: 1 })[0];
      const entity = standing ?? dim.spawnEntity(this.entityId, this.ridge(build), { initialRotation: yaw });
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
    return build.data.tentEntity !== undefined && Safe.entity(build.data.tentEntity)?.typeId === this.entityId;
  }

  public override dropReturns(build: Build): void {
    const dim = build.dimension();
    if (dim) Safe.spawnItem(dim, this.returns, 1, build.frame.platformCenter(this.dims.floorHeight + 1));
  }

  protected writeCell(): boolean {
    return true;
  }

  protected eraseCell(): void {}

  protected cellIsIntact(): boolean {
    return true;
  }
}
