// The geometry of the small tent (spec section 4) as data. No other module writes coordinates by hand.
import type { Vector3 } from "@minecraft/server";
import { Blocks, BlockStates, Items } from "./ids.js";
import type { CellPos } from "./safe.js";

export type Facing = "north" | "east" | "south" | "west";
export const FACINGS: readonly Facing[] = ["north", "east", "south", "west"];

export interface LocalCell {
  readonly u: number;
  readonly v: number;
  readonly y: number;
}

export type PieceKind = "stake" | "hole" | "post" | "beam" | "lash" | "joist" | "ladder" | "board" | "nail" | "tent";

export type JoistState = "none" | "center" | "offset";
export type JointState = "none" | "pos" | "neg"; // post tip; the beam leaves it toward +u (pos) or -u (neg)

// What a piece contributes to a scoutcamp:deck cell (level y=2).
export interface DeckContribution {
  readonly joint?: JointState;
  readonly beam?: boolean;
  readonly lashed?: boolean;
  readonly joist?: JoistState;
  readonly planksBit?: number; // 1 = A, 2 = B
  readonly nailedBit?: number; // 1 = A, 2 = B
}

export interface Piece {
  readonly id: string;
  readonly kind: PieceKind;
  readonly step: number; // 1..10
  readonly cells: readonly LocalCell[]; // cells it occupies (for the index, the outline and the free check)
  readonly center: LocalCell; // fractional, for aiming and for drops
  readonly deck?: DeckContribution; // only for pieces living at y=2
  readonly consumes?: string; // item id consumed when placing (long_log pieces consume the carried log)
  readonly returns?: string; // item id returned when removed ("ground_log" pieces return a long log on the ground)
}

export const STEP_COUNT = 10;
export const STEP_KINDS: readonly PieceKind[] = ["stake", "hole", "post", "beam", "lash", "joist", "ladder", "board", "nail", "tent"];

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

// Validation volume (spec section 4)
export const VOLUME = { uMin: -1, uMax: 3, vMin: -1, vMax: 3, yMin: -1, yMax: 5 } as const;
export const FOOTPRINT = { uMin: 0, uMax: 3, vMin: 0, vMax: 3 } as const;

// Pixel stacking of the deck layer (y=2): beam 1-7, joist 7-12, boards 12-16, nails 16-17
export const PX = { BEAM_BOTTOM: 1, BEAM_TOP: 7, JOIST_TOP: 12, BOARD_TOP: 16, NAIL_TOP: 17 } as const;
// Floor height above ground in blocks (deck at y=2, boards end at 16 px)
export const FLOOR_HEIGHT = DECK_Y + PX.BOARD_TOP / 16;

function range(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}

function buildPieces(): Piece[] {
  const pieces: Piece[] = [];

  pieces.push({ id: "stake", kind: "stake", step: 1, cells: [STAKE_CELL], center: { u: 1.5, v: -0.5, y: 0.5 } });

  CORNERS.forEach((c, i) => {
    pieces.push({
      id: `hole_${i}`,
      kind: "hole",
      step: 2,
      cells: [{ u: c.u, v: c.v, y: -1 }],
      center: { u: c.u + 0.5, v: c.v + 0.5, y: -0.5 },
    });
  });

  CORNERS.forEach((c, i) => {
    pieces.push({
      id: `post_${i}`,
      kind: "post",
      step: 3,
      cells: range(-1, DECK_Y).map((y) => ({ u: c.u, v: c.v, y })),
      center: { u: c.u + 0.5, v: c.v + 0.5, y: 1 },
      deck: { joint: c.u === 0 ? "pos" : "neg" }, // the beam leaves the corner toward the platform
      consumes: Items.LONG_LOG,
      returns: Items.LONG_LOG,
    });
  });

  for (const v of [0, 3]) {
    pieces.push({
      id: `beam_v${v}`,
      kind: "beam",
      step: 4,
      cells: range(0, 3).map((u) => ({ u, v, y: DECK_Y })),
      center: { u: 2, v: v + 0.5, y: DECK_Y + 0.2 },
      deck: { beam: true },
      consumes: Items.LONG_LOG,
      returns: Items.LONG_LOG,
    });
  }

  CORNERS.forEach((c, i) => {
    pieces.push({
      id: `lash_${i}`,
      kind: "lash",
      step: 5,
      cells: [{ u: c.u, v: c.v, y: DECK_Y }],
      center: { u: c.u + 0.5, v: c.v + 0.5, y: DECK_Y + 0.2 },
      deck: { lashed: true },
      consumes: Items.ROPE,
      returns: Items.ROPE,
    });
  });

  const joists: { u: number; state: JoistState; cu: number }[] = [
    { u: 0, state: "center", cu: 0.5 },
    { u: 1, state: "offset", cu: 2.0 },
    { u: 3, state: "center", cu: 3.5 },
  ];
  for (const j of joists) {
    pieces.push({
      id: `joist_u${j.u}`,
      kind: "joist",
      step: 6,
      cells: range(0, 3).map((v) => ({ u: j.u, v, y: DECK_Y })),
      center: { u: j.cu, v: 2, y: DECK_Y + 0.5 },
      deck: { joist: j.state },
      consumes: Items.JOIST,
      returns: Items.JOIST,
    });
  }

  for (const y of range(0, 2)) {
    pieces.push({
      id: `ladder_${y}`,
      kind: "ladder",
      step: 7,
      cells: [{ u: LADDER_U, v: LADDER_V, y }],
      center: { u: LADDER_U + 0.5, v: LADDER_V + 0.5, y: y + 0.5 },
      consumes: Items.LADDER,
      returns: Items.LADDER,
    });
  }

  for (const v of range(0, 3)) {
    for (const half of ["a", "b"] as const) {
      const bit = half === "a" ? 1 : 2;
      const cv = v + (half === "a" ? 0.25 : 0.75); // A = low-v half, B = high-v half
      pieces.push({
        id: `board_v${v}_${half}`,
        kind: "board",
        step: 8,
        cells: range(0, 3).map((u) => ({ u, v, y: DECK_Y })),
        center: { u: 2, v: cv, y: DECK_Y + 0.7 },
        deck: { planksBit: bit },
        consumes: Items.BOARD,
        returns: Items.BOARD,
      });
    }
  }

  for (const v of range(0, 3)) {
    for (const half of ["a", "b"] as const) {
      const bit = half === "a" ? 1 : 2;
      const cv = v + (half === "a" ? 0.25 : 0.75);
      pieces.push({
        id: `nail_v${v}_${half}`,
        kind: "nail",
        step: 9,
        cells: range(0, 3).map((u) => ({ u, v, y: DECK_Y })),
        center: { u: 2, v: cv, y: DECK_Y + 0.8 },
        deck: { nailedBit: bit },
        consumes: Items.NAIL,
      });
    }
  }

  pieces.push({
    id: "tent",
    kind: "tent",
    step: 10,
    cells: [],
    center: { u: 2, v: 2, y: DECK_Y + 1.5 },
    consumes: Items.ROLLED_TENT,
    returns: Items.ROLLED_TENT,
  });

  return pieces;
}

export const PIECES: readonly Piece[] = buildPieces();
const PIECE_BY_ID: ReadonlyMap<string, Piece> = new Map(PIECES.map((p) => [p.id, p]));

export function pieceById(id: string): Piece | undefined {
  return PIECE_BY_ID.get(id);
}

export function piecesOfStep(step: number): Piece[] {
  return PIECES.filter((p) => p.step === step);
}

// The board a nail belongs to, and the nail of a board
export function boardOfNail(nail: Piece): Piece | undefined {
  return nail.kind === "nail" ? pieceById(nail.id.replace("nail_", "board_")) : undefined;
}
export function nailOfBoard(board: Piece): Piece | undefined {
  return board.kind === "board" ? pieceById(board.id.replace("board_", "nail_")) : undefined;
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

// Yaw (degrees) an entity needs to "look" along the build's forward axis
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

// A placed build: origin (stake cell) + facing. Converts local cells to world cells.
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

  // Fractional world point for a fractional local point (0..1 inside a cell maps to the cell's extent)
  point(p: LocalCell): Vector3 {
    const a = AXES[this.facing];
    // Local cell c spans [c, c+1) and maps to world cell w = origin + s*(c - stake), spanning [w, w+1).
    // Along an axis with sign s = -1 the fraction flips, which is the same as adding 1 to s*(l - stake).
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

  // Axis-aligned world box (inclusive integer cells) of the validation volume
  volumeBox(): { min: CellPos; max: CellPos } {
    const a = this.cell({ u: VOLUME.uMin, v: VOLUME.vMin, y: VOLUME.yMin });
    const b = this.cell({ u: VOLUME.uMax, v: VOLUME.vMax, y: VOLUME.yMax });
    return {
      min: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), z: Math.min(a.z, b.z) },
      max: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), z: Math.max(a.z, b.z) },
    };
  }

  // World-space axis-aligned box (fractional) covered by a piece, for outlines
  pieceBox(piece: Piece): { min: Vector3; max: Vector3 } | undefined {
    if (piece.cells.length === 0) return undefined;
    let min: CellPos | undefined;
    let max: CellPos | undefined;
    for (const c of piece.cells) {
      const w = this.cell(c);
      min = min ? { x: Math.min(min.x, w.x), y: Math.min(min.y, w.y), z: Math.min(min.z, w.z) } : w;
      max = max ? { x: Math.max(max.x, w.x), y: Math.max(max.y, w.y), z: Math.max(max.z, w.z) } : w;
    }
    if (!min || !max) return undefined;
    return { min: { x: min.x, y: min.y, z: min.z }, max: { x: max.x + 1, y: max.y + 1, z: max.z + 1 } };
  }

  // Center of the platform (for the tent) at a given local y
  platformCenter(y: number): Vector3 {
    return this.point({ u: 2, v: 2, y });
  }

  // Fractional local coordinates of a world point (inverse of point())
  localOf(w: Vector3): LocalCell {
    const a = AXES[this.facing];
    const sx = a.right.x + a.forward.x;
    const sz = a.right.z + a.forward.z;
    const relX = w.x - this.origin.x - (sx < 0 ? 1 : 0);
    const relZ = w.z - this.origin.z - (sz < 0 ? 1 : 0);
    const lx = sx * relX;
    const lz = sz * relZ;
    const du = a.right.x !== 0 ? lx : lz;
    const dv = a.forward.x !== 0 ? lx : lz;
    return { u: STAKE_CELL.u + du, v: STAKE_CELL.v + dv, y: w.y - this.origin.y };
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

  // The real-size outline of a piece (spec section 8: a hole is 1 cell, a post a column of 4, a beam a row of 4)
  pieceOutline(piece: Piece): { min: Vector3; max: Vector3 } | undefined {
    const b = pieceLocalBox(piece);
    return b ? this.worldBox(b) : undefined;
  }
}

export interface LocalBox {
  readonly uMin: number;
  readonly uMax: number;
  readonly vMin: number;
  readonly vMax: number;
  readonly yMin: number;
  readonly yMax: number;
}

// Fractional local box of a piece, with the pixel heights of the deck layer (beam 0-6, joist 6-10, board 10-13)
export function pieceLocalBox(piece: Piece): LocalBox | undefined {
  if (piece.cells.length === 0) return undefined;
  let uMin = Infinity;
  let uMax = -Infinity;
  let vMin = Infinity;
  let vMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const c of piece.cells) {
    uMin = Math.min(uMin, c.u);
    uMax = Math.max(uMax, c.u + 1);
    vMin = Math.min(vMin, c.v);
    vMax = Math.max(vMax, c.v + 1);
    yMin = Math.min(yMin, c.y);
    yMax = Math.max(yMax, c.y + 1);
  }
  const px = (n: number): number => n / 16;
  switch (piece.kind) {
    case "beam":
      return { uMin, uMax, vMin: vMin + px(5), vMax: vMax - px(5), yMin: yMin + px(PX.BEAM_BOTTOM), yMax: yMin + px(PX.BEAM_TOP) };
    case "lash":
      return { uMin: uMin + px(3), uMax: uMax - px(3), vMin: vMin + px(3), vMax: vMax - px(3), yMin, yMax: yMin + px(8) };
    case "joist": {
      const offset = piece.deck?.joist === "offset" ? 0.5 : 0;
      return { uMin: uMin + px(6) + offset, uMax: uMax - px(6) + offset, vMin, vMax, yMin: yMin + px(PX.BEAM_TOP), yMax: yMin + px(PX.JOIST_TOP) };
    }
    case "board":
    case "nail": {
      const bit = piece.deck?.planksBit ?? piece.deck?.nailedBit ?? 1;
      const half = bit === 1 ? { vMin, vMax: vMin + 0.5 } : { vMin: vMin + 0.5, vMax };
      return { uMin, uMax, ...half, yMin: yMin + px(PX.JOIST_TOP), yMax: yMin + px(piece.kind === "nail" ? PX.NAIL_TOP : PX.BOARD_TOP) };
    }
    default:
      return { uMin, uMax, vMin, vMax, yMin, yMax };
  }
}

export function boxesOverlap(a: { min: CellPos; max: CellPos }, b: { min: CellPos; max: CellPos }): boolean {
  return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.y <= b.max.y && a.max.y >= b.min.y && a.min.z <= b.max.z && a.max.z >= b.min.z;
}

// ---- Deck permutation state helpers ----

export interface DeckStates {
  joint: JointState;
  beam: boolean;
  lashed: boolean;
  joist: JoistState;
  planks: number;
  nailed: number;
  facing: Facing;
}

export function emptyDeck(facing: Facing): DeckStates {
  return { joint: "none", beam: false, lashed: false, joist: "none", planks: 0, nailed: 0, facing };
}

export function deckIsEmpty(d: DeckStates): boolean {
  return d.joint === "none" && !d.beam && !d.lashed && d.joist === "none" && d.planks === 0 && d.nailed === 0;
}

export function applyContribution(d: DeckStates, c: DeckContribution, on: boolean): DeckStates {
  const out: DeckStates = { ...d };
  if (c.joint !== undefined) out.joint = on ? c.joint : "none";
  if (c.beam !== undefined) out.beam = on;
  if (c.lashed !== undefined) out.lashed = on;
  if (c.joist !== undefined) out.joist = on ? c.joist : "none";
  if (c.planksBit !== undefined) out.planks = on ? out.planks | c.planksBit : out.planks & ~c.planksBit;
  if (c.nailedBit !== undefined) out.nailed = on ? out.nailed | c.nailedBit : out.nailed & ~c.nailedBit;
  return out;
}

export function deckStatesToRecord(d: DeckStates): Record<string, boolean | number | string> {
  return {
    [BlockStates.JOINT]: d.joint,
    [BlockStates.BEAM]: d.beam,
    [BlockStates.LASHED]: d.lashed,
    [BlockStates.JOIST]: d.joist,
    [BlockStates.PLANKS]: d.planks,
    [BlockStates.NAILED]: d.nailed,
    [BlockStates.FACING]: d.facing,
  };
}

export function deckStatesFromRecord(r: Record<string, boolean | number | string>, fallbackFacing: Facing): DeckStates | undefined {
  const joint = r[BlockStates.JOINT];
  const beam = r[BlockStates.BEAM];
  const lashed = r[BlockStates.LASHED];
  const joist = r[BlockStates.JOIST];
  const planks = r[BlockStates.PLANKS];
  const nailed = r[BlockStates.NAILED];
  const facing = r[BlockStates.FACING];
  if (joint !== "none" && joint !== "pos" && joint !== "neg") return undefined;
  if (typeof beam !== "boolean" || typeof lashed !== "boolean") return undefined;
  if (joist !== "none" && joist !== "center" && joist !== "offset") return undefined;
  if (typeof planks !== "number" || typeof nailed !== "number") return undefined;
  return { joint, beam, lashed, joist, planks, nailed, facing: isFacing(facing) ? facing : fallbackFacing };
}

// Does the deck block at a cell "contain" a given contribution?
export function deckHas(d: DeckStates, c: DeckContribution): boolean {
  if (c.joint !== undefined && d.joint !== c.joint) return false;
  if (c.beam !== undefined && !d.beam) return false;
  if (c.lashed !== undefined && !d.lashed) return false;
  if (c.joist !== undefined && d.joist !== c.joist) return false;
  if (c.planksBit !== undefined && (d.planks & c.planksBit) === 0) return false;
  if (c.nailedBit !== undefined && (d.nailed & c.nailedBit) === 0) return false;
  return true;
}

export const BLOCK_OF_KIND = {
  stake: Blocks.STAKE,
  post: Blocks.POST,
  deck: Blocks.DECK,
} as const;
