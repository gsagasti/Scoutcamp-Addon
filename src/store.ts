// Persistence of builds in world dynamic properties + in-memory index from world cell to pieces.
import type { Dimension } from "@minecraft/server";
import { Props } from "./ids.js";
import { Frame, PIECES, STEP_COUNT, isFacing, pieceById, piecesOfStep, type Facing, type Piece } from "./layout.js";
import {
  cellKey,
  isInt,
  isRecord,
  isStringArray,
  safeGetDimension,
  safeGetWorldProperty,
  safeJsonParse,
  safeSetWorldProperty,
  type CellPos,
} from "./safe.js";

export interface BuildData {
  id: string;
  dimension: string;
  origin: CellPos;
  facing: Facing;
  owner: string;
  placed: string[];
  complete: boolean;
  tentEntity?: string;
}

export interface StepProgress {
  step: number; // 1..10, or 11 when everything is placed
  done: number;
  total: number;
}

export class Build {
  readonly frame: Frame;
  private readonly placedSet: Set<string>;

  constructor(readonly data: BuildData) {
    this.frame = new Frame(data.origin, data.facing);
    this.placedSet = new Set(data.placed);
  }

  get id(): string {
    return this.data.id;
  }

  get dimensionId(): string {
    return this.data.dimension;
  }

  dimension(): Dimension | undefined {
    return safeGetDimension(this.data.dimension);
  }

  isPlaced(pieceId: string): boolean {
    return this.placedSet.has(pieceId);
  }

  setPlaced(pieceId: string, on: boolean): boolean {
    const had = this.placedSet.has(pieceId);
    if (on === had) return false;
    if (on) this.placedSet.add(pieceId);
    else this.placedSet.delete(pieceId);
    this.data.placed = [...this.placedSet];
    return true;
  }

  placedPieces(): Piece[] {
    const out: Piece[] = [];
    for (const id of this.placedSet) {
      const p = pieceById(id);
      if (p) out.push(p);
    }
    return out;
  }

  // The current step is the first one with a pending piece (spec: breaking a piece moves the build back)
  progress(): StepProgress {
    for (let step = 1; step <= STEP_COUNT; step++) {
      const pieces = piecesOfStep(step);
      const done = pieces.filter((p) => this.placedSet.has(p.id)).length;
      if (done < pieces.length) return { step, done, total: pieces.length };
    }
    return { step: STEP_COUNT + 1, done: 1, total: 1 };
  }

  currentStep(): number {
    return this.progress().step;
  }

  pendingPieces(step: number): Piece[] {
    return piecesOfStep(step).filter((p) => !this.placedSet.has(p.id));
  }

  // Highest step that has at least one placed piece (0 when nothing is placed)
  highestPlacedStep(): number {
    let max = 0;
    for (const p of this.placedPieces()) if (p.step > max) max = p.step;
    return max;
  }

  // Pieces (placed or not) that occupy a world cell
  piecesAt(cell: CellPos): Piece[] {
    const out: Piece[] = [];
    for (const p of PIECES) {
      for (const c of p.cells) {
        const w = this.frame.cell(c);
        if (w.x === cell.x && w.y === cell.y && w.z === cell.z) {
          out.push(p);
          break;
        }
      }
    }
    return out;
  }

  toJSON(): string {
    return JSON.stringify(this.data);
  }
}

function parseBuild(raw: unknown): BuildData | undefined {
  if (!isRecord(raw)) return undefined;
  const { id, dimension, origin, facing, owner, placed, complete, tentEntity } = raw;
  if (typeof id !== "string" || typeof dimension !== "string" || typeof owner !== "string") return undefined;
  if (!isRecord(origin) || !isInt(origin.x) || !isInt(origin.y) || !isInt(origin.z)) return undefined;
  if (!isFacing(facing)) return undefined;
  if (!isStringArray(placed)) return undefined;
  if (typeof complete !== "boolean") return undefined;
  if (tentEntity !== undefined && typeof tentEntity !== "string") return undefined;
  const validPlaced = placed.filter((p) => pieceById(p) !== undefined);
  const data: BuildData = {
    id,
    dimension,
    origin: { x: origin.x, y: origin.y, z: origin.z },
    facing,
    owner,
    placed: validPlaced,
    complete,
  };
  if (tentEntity !== undefined) data.tentEntity = tentEntity;
  return data;
}

export class Store {
  private readonly builds = new Map<string, Build>();
  // world cell → build ids whose pieces (placed or not) occupy that cell
  private readonly cellIndex = new Map<string, Set<string>>();
  private loaded = false;

  load(): void {
    if (this.loaded) return;
    this.loaded = true;
    const idsRaw = safeGetWorldProperty(Props.BUILD_IDS);
    const ids = typeof idsRaw === "string" ? safeJsonParse(idsRaw) : undefined;
    if (!isStringArray(ids)) {
      if (idsRaw !== undefined) console.warn("[scoutcamp] build list is corrupt; starting empty");
      return;
    }
    for (const id of ids) {
      const raw = safeGetWorldProperty(Props.BUILD_PREFIX + id);
      const data = typeof raw === "string" ? parseBuild(safeJsonParse(raw)) : undefined;
      if (!data) {
        console.warn(`[scoutcamp] build ${id} is corrupt; discarded`);
        safeSetWorldProperty(Props.BUILD_PREFIX + id, undefined);
        continue;
      }
      this.index(new Build(data));
    }
    this.saveIds();
  }

  all(): Build[] {
    return [...this.builds.values()];
  }

  get(id: string): Build | undefined {
    return this.builds.get(id);
  }

  nextId(): string {
    const raw = safeGetWorldProperty(Props.NEXT_ID);
    const n = isInt(raw) ? raw : 1;
    safeSetWorldProperty(Props.NEXT_ID, n + 1);
    return `b${n}`;
  }

  add(data: BuildData): Build {
    const build = new Build(data);
    this.index(build);
    this.save(build);
    this.saveIds();
    return build;
  }

  remove(id: string): void {
    const build = this.builds.get(id);
    if (!build) return;
    this.unindex(build);
    safeSetWorldProperty(Props.BUILD_PREFIX + id, undefined);
    this.saveIds();
  }

  save(build: Build): void {
    safeSetWorldProperty(Props.BUILD_PREFIX + build.id, build.toJSON());
  }

  // Builds whose pieces occupy a world cell
  buildsAt(dimensionId: string, cell: CellPos): Build[] {
    const ids = this.cellIndex.get(cellKey(dimensionId, cell));
    if (!ids) return [];
    const out: Build[] = [];
    for (const id of ids) {
      const b = this.builds.get(id);
      if (b) out.push(b);
    }
    return out;
  }

  // Unfinished build owned by a player, if any
  unfinishedOf(playerId: string): Build | undefined {
    for (const b of this.builds.values()) if (b.data.owner === playerId && !b.data.complete) return b;
    return undefined;
  }

  // Nearest build (any owner) to a point in a dimension, optionally only unfinished ones
  nearest(dimensionId: string, point: { x: number; y: number; z: number }, maxDistance: number, unfinishedOnly: boolean): Build | undefined {
    let best: Build | undefined;
    let bestD = maxDistance;
    for (const b of this.builds.values()) {
      if (b.dimensionId !== dimensionId) continue;
      if (unfinishedOnly && b.data.complete) continue;
      const c = b.frame.platformCenter(1);
      const d = Math.hypot(c.x - point.x, c.y - point.y, c.z - point.z);
      if (d <= bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  private index(build: Build): void {
    this.builds.set(build.id, build);
    for (const p of PIECES) {
      for (const c of p.cells) {
        const key = cellKey(build.dimensionId, build.frame.cell(c));
        let set = this.cellIndex.get(key);
        if (!set) {
          set = new Set();
          this.cellIndex.set(key, set);
        }
        set.add(build.id);
      }
    }
  }

  private unindex(build: Build): void {
    this.builds.delete(build.id);
    for (const p of PIECES) {
      for (const c of p.cells) {
        const key = cellKey(build.dimensionId, build.frame.cell(c));
        const set = this.cellIndex.get(key);
        if (!set) continue;
        set.delete(build.id);
        if (set.size === 0) this.cellIndex.delete(key);
      }
    }
  }

  private saveIds(): void {
    safeSetWorldProperty(Props.BUILD_IDS, JSON.stringify([...this.builds.keys()]));
  }
}

export const store = new Store();
