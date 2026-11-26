// The geometry of the small tent (spec section 4) as data: local axes, the frame that maps them to the world,
// and the fixed dimensions. The pieces themselves live in pieces.ts.
import type { Vector3 } from "@minecraft/server";
import { Items } from "../util/ids.js";
import { type CellPos } from "../util/safe.js";

export type Facing = "north" | "east" | "south" | "west";
export const FACINGS: readonly Facing[] = ["north", "east", "south", "west"];

export interface LocalCell {
  readonly u: number;
  readonly v: number;
  readonly y: number;
}

export interface LocalBox {
  readonly uMin: number;
  readonly uMax: number;
  readonly vMin: number;
  readonly vMax: number;
  readonly yMin: number;
  readonly yMax: number;
}

export const STEP_COUNT = 10;

// Which item the player must use in each step (steps 2 and 7 are checked against the world)
export const STEP_ITEM: Readonly<Record<number, string | undefined>> = {
  1: Items.PLAN,
  2: undefined,
  3: Items.LONG_LOG,
  4: Items.LONG_LOG,
  5: Items.ROPE,
  6: Items.JOIST,
  7: Items.LADDER,
  8: Items.BOARD,
  9: Items.HAMMER,
  10: Items.ROLLED_TENT,
};

export const CORNERS: readonly { u: number; v: number }[] = [
  { u: 0, v: 0 },
  { u: 3, v: 0 },
  { u: 0, v: 3 },
  { u: 3, v: 3 },
];

export const STAKE_CELL: LocalCell = { u: 1, v: -1, y: 0 };
export const LADDER_U = -1;
export const LADDER_V = 0;
export const DECK_Y = 2;

// Validation volume and footprint (spec section 4)
export const VOLUME = { uMin: -1, uMax: 3, vMin: -1, vMax: 3, yMin: -1, yMax: 5 } as const;
export const FOOTPRINT = { uMin: 0, uMax: 3, vMin: 0, vMax: 3 } as const;

// Pixel stacking of the deck layer (y=2): beam 1-7, joist 7-12, boards 12-16, nails 16-17
export const PX = { BEAM_BOTTOM: 1, BEAM_TOP: 7, JOIST_TOP: 12, BOARD_TOP: 16, NAIL_TOP: 17 } as const;
// Floor height above ground in blocks
export const FLOOR_HEIGHT = DECK_Y + PX.BOARD_TOP / 16;

export function range(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}

// ---- Orientation ----

interface Axes {
  readonly forward: { x: number; z: number };
  readonly right: { x: number; z: number };
}

const AXES: Readonly<Record<Facing, Axes>> = {
  north: { forward: { x: 0, z: -1 }, right: { x: 1, z: 0 } },
  east: { forward: { x: 1, z: 0 }, right: { x: 0, z: 1 } },
  south: { forward: { x: 0, z: 1 }, right: { x: -1, z: 0 } },
  west: { forward: { x: -1, z: 0 }, right: { x: 0, z: -1 } },
};

// Bedrock yaw: 0 = south (+z), 90 = west (-x), ±180 = north (-z), -90 = east (+x)
export function facingFromYaw(yaw: number): Facing {
  let a = yaw % 360;
  if (a < -180) a += 360;
  if (a > 180) a -= 360;
  if (a >= -45 && a < 45) return "south";
  if (a >= 45 && a < 135) return "west";
  if (a >= -135 && a < -45) return "east";
  return "north";
}

// Yaw (degrees) an entity needs to look along the build's forward axis
export function yawOfFacing(f: Facing): number {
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

export function isFacing(v: unknown): v is Facing {
  return typeof v === "string" && (FACINGS as readonly string[]).includes(v);
}

// Where a build stands: origin (stake cell) + facing. Converts local cells and points to the world and back.
export class Frame {
  constructor(
    public readonly origin: CellPos,
    public readonly facing: Facing,
  ) {}

  // Integer world cell for an integer local cell
  cell(c: LocalCell): CellPos {
    const a = AXES[this.facing];
    const du = c.u - STAKE_CELL.u;
    const dv = c.v - STAKE_CELL.v;
    return {
      x: this.origin.x + du * a.right.x + dv * a.forward.x,
      y: this.origin.y + c.y,
      z: this.origin.z + du * a.right.z + dv * a.forward.z,
    };
  }

  // Fractional world point for a fractional local point. Local cell c spans [c, c+1) and maps to world cell
  // w = origin + s*(c - stake) spanning [w, w+1); along an axis with sign s = -1 the fraction flips, which is
  // the same as adding 1 to s*(l - stake).
  point(p: LocalCell): Vector3 {
    const a = AXES[this.facing];
    const du = p.u - STAKE_CELL.u;
    const dv = p.v - STAKE_CELL.v;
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
  localOf(w: Vector3): LocalCell {
    const a = AXES[this.facing];
    const sx = a.right.x + a.forward.x;
    const sz = a.right.z + a.forward.z;
    const lx = sx * (w.x - this.origin.x - (sx < 0 ? 1 : 0));
    const lz = sz * (w.z - this.origin.z - (sz < 0 ? 1 : 0));
    const du = a.right.x !== 0 ? lx : lz;
    const dv = a.forward.x !== 0 ? lx : lz;
    return { u: STAKE_CELL.u + du, v: STAKE_CELL.v + dv, y: w.y - this.origin.y };
  }

  // Axis-aligned world box (inclusive integer cells) of the validation volume
  volumeBox(): { min: CellPos; max: CellPos } {
    const a = this.cell({ u: VOLUME.uMin, v: VOLUME.vMin, y: VOLUME.yMin });
    const b = this.cell({ u: VOLUME.uMax, v: VOLUME.vMax, y: VOLUME.yMax });
    return {
      min: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), z: Math.min(a.z, b.z) },
      max: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), z: Math.max(a.z, b.z) },
    };
  }

  // World-space box of a fractional local box (handles axis flips)
  worldBox(b: LocalBox): { min: Vector3; max: Vector3 } {
    const a = this.point({ u: b.uMin, v: b.vMin, y: b.yMin });
    const c = this.point({ u: b.uMax, v: b.vMax, y: b.yMax });
    return {
      min: { x: Math.min(a.x, c.x), y: Math.min(a.y, c.y), z: Math.min(a.z, c.z) },
      max: { x: Math.max(a.x, c.x), y: Math.max(a.y, c.y), z: Math.max(a.z, c.z) },
    };
  }

  // Center of the platform at a given local y
  platformCenter(y: number): Vector3 {
    return this.point({ u: 2, v: 2, y });
  }
}

export function boxesOverlap(a: { min: CellPos; max: CellPos }, b: { min: CellPos; max: CellPos }): boolean {
  return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.y <= b.max.y && a.max.y >= b.min.y && a.min.z <= b.max.z && a.max.z >= b.min.z;
}
