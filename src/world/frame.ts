// Where a construction stands in the world (origin = stake cell, plus facing). Converts local (u, v, y) to world
// coordinates and back. u = to the player's right, v = forward, y = 0 is the first air block above the ground.
import type { Vector3 } from "@minecraft/server";
import type { CellPos } from "../helpers/safe.js";
import type { Dimensions, LocalBox, LocalCell } from "./dimensions.js";

export type Facing = "north" | "east" | "south" | "west";

interface Axes {
  readonly forward: { x: number; z: number };
  readonly right: { x: number; z: number };
}

export class Frame {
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
    const a = (((yaw % 360) + 540) % 360) - 180; // normalized to -180..180
    if (a >= -45 && a < 45) return "south";
    if (a >= 45 && a < 135) return "west";
    if (a >= -135 && a < -45) return "east";
    return "north";
  }

  public static yawOf(f: Facing): number {
    return { south: 0, west: 90, north: 180, east: -90 }[f];
  }

  public static isFacing(v: unknown): v is Facing {
    return v === "north" || v === "east" || v === "south" || v === "west";
  }

  // Integer world cell for an integer local cell
  public cell(c: LocalCell): CellPos {
    const a = Frame.AXES[this.facing];
    const du = c.u - this.dims.stake.u;
    const dv = c.v - this.dims.stake.v;
    return { x: this.origin.x + du * a.right.x + dv * a.forward.x, y: this.origin.y + c.y, z: this.origin.z + du * a.right.z + dv * a.forward.z };
  }

  // Fractional world point for a fractional local point. Along an axis that runs negative in the world the
  // fraction inside the cell flips, which is the same as adding 1.
  public point(p: LocalCell): Vector3 {
    const a = Frame.AXES[this.facing];
    const du = p.u - this.dims.stake.u;
    const dv = p.v - this.dims.stake.v;
    const sx = a.right.x + a.forward.x; // exactly one of the two is non-zero
    const sz = a.right.z + a.forward.z;
    return {
      x: this.origin.x + a.right.x * du + a.forward.x * dv + (sx < 0 ? 1 : 0),
      y: this.origin.y + p.y,
      z: this.origin.z + a.right.z * du + a.forward.z * dv + (sz < 0 ? 1 : 0),
    };
  }

  // Fractional local coordinates of a world point (inverse of point)
  public localOf(w: Vector3): LocalCell {
    const a = Frame.AXES[this.facing];
    const sx = a.right.x + a.forward.x;
    const sz = a.right.z + a.forward.z;
    const lx = sx * (w.x - this.origin.x - (sx < 0 ? 1 : 0));
    const lz = sz * (w.z - this.origin.z - (sz < 0 ? 1 : 0));
    return { u: this.dims.stake.u + (a.right.x !== 0 ? lx : lz), v: this.dims.stake.v + (a.forward.x !== 0 ? lx : lz), y: w.y - this.origin.y };
  }

  // World box (inclusive integer cells) of the validation volume
  public volumeBox(): { min: CellPos; max: CellPos } {
    const v = this.dims.volume;
    const a = this.cell({ u: v.uMin, v: v.vMin, y: v.yMin });
    const b = this.cell({ u: v.uMax, v: v.vMax, y: v.yMax });
    return { min: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), z: Math.min(a.z, b.z) }, max: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), z: Math.max(a.z, b.z) } };
  }

  // World box of a fractional local box
  public worldBox(b: LocalBox): { min: Vector3; max: Vector3 } {
    const a = this.point({ u: b.uMin, v: b.vMin, y: b.yMin });
    const c = this.point({ u: b.uMax, v: b.vMax, y: b.yMax });
    return { min: { x: Math.min(a.x, c.x), y: Math.min(a.y, c.y), z: Math.min(a.z, c.z) }, max: { x: Math.max(a.x, c.x), y: Math.max(a.y, c.y), z: Math.max(a.z, c.z) } };
  }

  public platformCenter(y: number): Vector3 {
    const f = this.dims.footprint;
    return this.point({ u: (f.uMin + f.uMax + 1) / 2, v: (f.vMin + f.vMax + 1) / 2, y });
  }
}
