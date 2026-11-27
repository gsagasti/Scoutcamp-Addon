// Where a construction stands in the world: origin (stake cell) + facing. Converts local cells and points to
// world coordinates and back.
import type { Vector3 } from "@minecraft/server";
import type { CellPos } from "../helpers/safe.js";
import type { Dimensions, LocalBox, LocalCell } from "./dimensions.js";

export type Facing = "north" | "east" | "south" | "west";

interface Axes {
  readonly forward: { x: number; z: number };
  readonly right: { x: number; z: number };
}

export class Frame {
  private static readonly FACINGS: readonly Facing[] = ["north", "east", "south", "west"];

  // World x/z of the local v (forward) and u (right) axes for each facing
  private static readonly AXES: Readonly<Record<Facing, Axes>> = {
    north: { forward: { x: 0, z: -1 }, right: { x: 1, z: 0 } },
    east: { forward: { x: 1, z: 0 }, right: { x: 0, z: 1 } },
    south: { forward: { x: 0, z: 1 }, right: { x: -1, z: 0 } },
    west: { forward: { x: -1, z: 0 }, right: { x: 0, z: -1 } },
  };

  constructor(
    public readonly origin: CellPos,
    public readonly facing: Facing,
    public readonly dims: Dimensions,
  ) {}

  // Bedrock yaw: 0 = south (+z), 90 = west (-x), ±180 = north (-z), -90 = east (+x)
  public static facingFromYaw(yaw: number): Facing {
    let a = yaw % 360;
    if (a < -180) a += 360;
    if (a > 180) a -= 360;
    if (a >= -45 && a < 45) return "south";
    if (a >= 45 && a < 135) return "west";
    if (a >= -135 && a < -45) return "east";
    return "north";
  }

  // Yaw (degrees) an entity needs to look along a facing
  public static yawOf(f: Facing): number {
    switch (f) {
      case "south":
        return 0;
      case "west":
        return 90;
      case "north":
        return 180;
      case "east":
        return -90;
    }
  }

  public static isFacing(v: unknown): v is Facing {
    return typeof v === "string" && (Frame.FACINGS as readonly string[]).includes(v);
  }

  private get axes(): Axes {
    return Frame.AXES[this.facing];
  }

  // Integer world cell for an integer local cell
  public cell(c: LocalCell): CellPos {
    const a = this.axes;
    const du = c.u - this.dims.stake.u;
    const dv = c.v - this.dims.stake.v;
    return {
      x: this.origin.x + du * a.right.x + dv * a.forward.x,
      y: this.origin.y + c.y,
      z: this.origin.z + du * a.right.z + dv * a.forward.z,
    };
  }

  // Fractional world point for a fractional local point. Local cell c spans [c, c+1) and maps to world cell
  // w = origin + s*(c - stake) spanning [w, w+1); along an axis with sign s = -1 the fraction flips, which is
  // the same as adding 1 to s*(l - stake).
  public point(p: LocalCell): Vector3 {
    const a = this.axes;
    const du = p.u - this.dims.stake.u;
    const dv = p.v - this.dims.stake.v;
    const sx = a.right.x + a.forward.x; // exactly one of the two is non-zero for a cardinal facing
    const sz = a.right.z + a.forward.z;
    const fx = a.right.x * du + a.forward.x * dv;
    const fz = a.right.z * du + a.forward.z * dv;
    return {
      x: this.origin.x + fx + (sx < 0 ? 1 : 0),
      y: this.origin.y + p.y,
      z: this.origin.z + fz + (sz < 0 ? 1 : 0),
    };
  }

  // Fractional local coordinates of a world point (inverse of point())
  public localOf(w: Vector3): LocalCell {
    const a = this.axes;
    const sx = a.right.x + a.forward.x;
    const sz = a.right.z + a.forward.z;
    const lx = sx * (w.x - this.origin.x - (sx < 0 ? 1 : 0));
    const lz = sz * (w.z - this.origin.z - (sz < 0 ? 1 : 0));
    const du = a.right.x !== 0 ? lx : lz;
    const dv = a.forward.x !== 0 ? lx : lz;
    return { u: this.dims.stake.u + du, v: this.dims.stake.v + dv, y: w.y - this.origin.y };
  }

  // Axis-aligned world box (inclusive integer cells) of the validation volume
  public volumeBox(): { min: CellPos; max: CellPos } {
    const v = this.dims.volume;
    const a = this.cell({ u: v.uMin, v: v.vMin, y: v.yMin });
    const b = this.cell({ u: v.uMax, v: v.vMax, y: v.yMax });
    return {
      min: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), z: Math.min(a.z, b.z) },
      max: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), z: Math.max(a.z, b.z) },
    };
  }

  // World-space box of a fractional local box (handles axis flips)
  public worldBox(b: LocalBox): { min: Vector3; max: Vector3 } {
    const a = this.point({ u: b.uMin, v: b.vMin, y: b.yMin });
    const c = this.point({ u: b.uMax, v: b.vMax, y: b.yMax });
    return {
      min: { x: Math.min(a.x, c.x), y: Math.min(a.y, c.y), z: Math.min(a.z, c.z) },
      max: { x: Math.max(a.x, c.x), y: Math.max(a.y, c.y), z: Math.max(a.z, c.z) },
    };
  }

  // Center of the platform at a given local y
  public platformCenter(y: number): Vector3 {
    const f = this.dims.footprint;
    return this.point({ u: (f.uMin + f.uMax + 1) / 2, v: (f.vMin + f.vMax + 1) / 2, y });
  }
}
