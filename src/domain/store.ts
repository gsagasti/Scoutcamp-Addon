// A Build is one tent under construction: where it stands, which pieces are placed, and the operations on it
// (place, remove, sync with the world). The Store persists builds in world dynamic properties and indexes
// their cells.
import type { Dimension, Player } from "@minecraft/server";
import { hud } from "../systems/hud.js";
import { Items, Props, Sounds } from "../util/ids.js";
import { Frame, STEP_COUNT, isFacing, type Facing } from "./layout.js";
import { layout, spawnItemAt, type Piece } from "./pieces.js";
import { Safe, Vec, type CellPos } from "../util/safe.js";
import { Text, Keys } from "../util/text.js";
import { Sound } from "../util/sound.js";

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
  readonly layout = layout;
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
    return Safe.dimension(this.data.dimension);
  }

  // ---- state ----

  isPlaced(pieceId: string): boolean {
    return this.placedSet.has(pieceId);
  }

  private setPlaced(pieceId: string, on: boolean): boolean {
    const had = this.placedSet.has(pieceId);
    if (on === had) return false;
    if (on) this.placedSet.add(pieceId);
    else this.placedSet.delete(pieceId);
    this.data.placed = [...this.placedSet];
    return true;
  }

  placedPieces(): Piece[] {
    return this.layout.pieces.filter((p) => this.placedSet.has(p.id));
  }

  // The current step is the first one with a pending piece, so removing a piece moves the build back
  progress(): StepProgress {
    for (let step = 1; step <= STEP_COUNT; step++) {
      const pieces = this.layout.ofStep(step);
      const done = pieces.filter((p) => this.placedSet.has(p.id)).length;
      if (done < pieces.length) return { step, done, total: pieces.length };
    }
    return { step: STEP_COUNT + 1, done: 1, total: 1 };
  }

  currentStep(): number {
    return this.progress().step;
  }

  pendingPieces(step: number): Piece[] {
    return this.layout.ofStep(step).filter((p) => !this.placedSet.has(p.id));
  }

  // The latest placed step, as the disassembly order sees it (nails count with their board)
  highestEffectiveStep(): { step: number; kind: string } {
    let step = 0;
    let kind = "stake";
    for (const p of this.placedPieces()) {
      if (p.effectiveStep > step) {
        step = p.effectiveStep;
        kind = p.kind === "nail" ? "board" : p.kind;
      }
    }
    return { step, kind };
  }

  // Pieces (placed or not) that occupy a world cell
  piecesAt(cell: CellPos): Piece[] {
    const out: Piece[] = [];
    for (const p of this.layout.pieces) {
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

  // ---- operations ----

  // Writes the piece into the world and records it. Tells the actor when the spot is blocked.
  place(piece: Piece, actor?: Player): boolean {
    const before = this.progress();
    const result = piece.canPlace(this);
    if (result !== "ok") {
      if (actor) {
        Text.send(actor, Text.t(result === "blocked" ? Keys.MSG_BLOCKED : Keys.MSG_CANNOT_PLACE_HERE));
        hud.denied(actor);
      }
      return false;
    }
    if (!piece.write(this)) {
      if (actor) hud.denied(actor);
      return false;
    }
    this.setPlaced(piece.id, true);
    const dim = this.dimension();
    if (dim && piece.kind !== "tent") Sound.at(dim, this.frame.point(piece.center), piece.sound);
    this.afterChange(before, actor);
    return true;
  }

  // Removes a placed piece (and whatever comes off with it), returns the material, re-evaluates the step.
  // Removing the stake cancels the whole build.
  remove(piece: Piece, actor?: Player): void {
    const before = this.progress();
    if (piece === this.layout.stake) {
      this.cancel(actor);
      return;
    }
    for (const p of piece.removedWith(this)) {
      p.erase(this);
      this.setPlaced(p.id, false);
      p.dropReturns(this);
    }
    const dim = this.dimension();
    if (dim) Sound.at(dim, this.frame.point(piece.center), Sounds.PLACE_WOOD);
    if (actor) Text.send(actor, Text.t(piece.kind === "tent" ? Keys.MSG_TENT_REMOVED : Keys.MSG_PIECE_REMOVED, Text.t(Keys.PIECE(piece.kind))));
    this.afterChange(before, actor);
  }

  // The stake comes out: the plan goes back to the ground and the build is forgotten
  private cancel(actor?: Player): void {
    const stake = this.layout.stake;
    stake.erase(this);
    const dim = this.dimension();
    if (dim) {
      spawnItemAt(dim, Items.PLAN, 1, this.frame.point(stake.center));
      Sound.at(dim, this.frame.point(stake.center), Sounds.PLACE_WOOD);
    }
    store.remove(this.id);
    if (actor) Text.send(actor, Text.t(Keys.MSG_PLAN_RETURNED));
  }

  // Debug: erase every placed piece from the world and forget the build. Also sweeps any addon block left in
  // the build's cells and the tent entity, so a build that lost track of its pieces still comes out clean.
  destroy(): void {
    for (const p of [...this.layout.pieces].reverse()) if (this.isPlaced(p.id)) p.erase(this);
    this.layout.tent.erase(this);
    const dim = this.dimension();
    if (dim) {
      for (const p of this.layout.pieces) {
        for (const c of p.cells) {
          const block = Safe.block(dim, this.frame.cell(c));
          if (block && block.typeId.startsWith("scoutcamp:")) Safe.guarded("destroy.sweep", () => block.setType("minecraft:air"));
        }
      }
    }
    store.remove(this.id);
  }

  // Compares the saved state with the world (spec section 12). Holes and ladders are counted from the world,
  // other missing pieces are given up as lost. Unreadable cells leave the build untouched.
  syncWithWorld(actor?: Player): boolean {
    const before = this.progress();
    let changed = false;
    for (const piece of this.layout.pieces) {
      if (piece === this.layout.stake && this.data.complete) continue; // off the ground while the tent stands
      const intact = piece.isIntact(this);
      if (intact === undefined) continue;
      if (piece.countedFromWorld) {
        if (this.setPlaced(piece.id, intact)) changed = true;
      } else if (!intact && this.isPlaced(piece.id)) {
        if (piece === this.layout.stake) {
          // The stake is the handle to cancel a build: if something took it away, put it back
          if (piece.canPlace(this) === "ok" && piece.write(this)) continue;
        }
        if (piece === this.layout.tent) piece.erase(this); // forgets the entity and brings the stake back
        this.setPlaced(piece.id, false);
        changed = true;
      }
    }
    // Nothing left in the world and no stake to break: the build is gone, the plan goes back to the ground
    if (this.placedSet.size === 0 || (!this.isPlaced(this.layout.stake.id) && !this.data.complete)) {
      const dim = this.dimension();
      if (dim) spawnItemAt(dim, Items.PLAN, 1, this.frame.point(this.layout.stake.center));
      store.remove(this.id);
      return true;
    }
    if (changed) {
      const after = this.progress();
      if (actor && after.step === before.step && after.done > before.done) {
        const sample = this.layout.ofStep(after.step)[0];
        const dim = this.dimension();
        if (sample && dim) Sound.at(dim, actor.location, sample.sound);
      }
      this.afterChange(before, actor);
    }
    return changed;
  }

  // Debug "skip": every pending piece of the current step goes in, no materials needed
  forceStep(operator?: Player): number {
    const before = this.progress();
    if (before.step > STEP_COUNT) return 0;
    let n = 0;
    for (const piece of this.pendingPieces(before.step)) {
      if (piece.force(this)) {
        this.setPlaced(piece.id, true);
        n++;
      }
    }
    this.afterChange(before, operator);
    return n;
  }

  // Shared epilogue after any change: keep the complete flag honest, persist, tell the players
  private afterChange(before: StepProgress, actor?: Player): void {
    const after = this.progress();
    const complete = after.step > STEP_COUNT;
    const justFinished = complete && !this.data.complete;
    this.data.complete = complete;
    store.save(this);
    if (justFinished) hud.announceFinished(this, actor);
    else hud.announceChange(this, before, actor);
  }
}

function parseBuild(raw: unknown): BuildData | undefined {
  if (!Safe.isRecord(raw)) return undefined;
  const { id, dimension, origin, facing, owner, placed, complete, tentEntity } = raw;
  if (typeof id !== "string" || typeof dimension !== "string" || typeof owner !== "string") return undefined;
  if (!Safe.isRecord(origin) || !Safe.isInt(origin.x) || !Safe.isInt(origin.y) || !Safe.isInt(origin.z)) return undefined;
  if (!isFacing(facing)) return undefined;
  if (!Safe.isStringArray(placed)) return undefined;
  if (typeof complete !== "boolean") return undefined;
  if (tentEntity !== undefined && typeof tentEntity !== "string") return undefined;
  const data: BuildData = {
    id,
    dimension,
    origin: { x: origin.x, y: origin.y, z: origin.z },
    facing,
    owner,
    placed: placed.filter((p) => layout.byId(p) !== undefined),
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
    const idsRaw = Safe.worldProperty(Props.BUILD_IDS);
    const ids = typeof idsRaw === "string" ? Safe.json(idsRaw) : undefined;
    if (!Safe.isStringArray(ids)) {
      if (idsRaw !== undefined) console.warn("[scoutcamp] build list is corrupt; starting empty");
      return;
    }
    for (const id of ids) {
      const raw = Safe.worldProperty(Props.BUILD_PREFIX + id);
      const data = typeof raw === "string" ? parseBuild(Safe.json(raw)) : undefined;
      if (!data) {
        console.warn(`[scoutcamp] build ${id} is corrupt; discarded`);
        Safe.setWorldProperty(Props.BUILD_PREFIX + id, undefined);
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

  // Creates and persists a new build at a frame, owned by a player
  create(dimensionId: string, frame: Frame, ownerId: string): Build {
    const raw = Safe.worldProperty(Props.NEXT_ID);
    const n = Safe.isInt(raw) ? raw : 1;
    Safe.setWorldProperty(Props.NEXT_ID, n + 1);
    const build = new Build({ id: `b${n}`, dimension: dimensionId, origin: frame.origin, facing: frame.facing, owner: ownerId, placed: [], complete: false });
    this.index(build);
    this.save(build);
    this.saveIds();
    return build;
  }

  remove(id: string): void {
    const build = this.builds.get(id);
    if (!build) return;
    this.unindex(build);
    Safe.setWorldProperty(Props.BUILD_PREFIX + id, undefined);
    this.saveIds();
  }

  save(build: Build): void {
    if (!this.builds.has(build.id)) return; // cancelled meanwhile
    Safe.setWorldProperty(Props.BUILD_PREFIX + build.id, build.toJSON());
  }

  // Builds whose pieces occupy a world cell
  buildsAt(dimensionId: string, cell: CellPos): Build[] {
    const ids = this.cellIndex.get(Vec.key(dimensionId, cell));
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
    for (const p of build.layout.pieces) {
      for (const c of p.cells) {
        const key = Vec.key(build.dimensionId, build.frame.cell(c));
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
    for (const p of build.layout.pieces) {
      for (const c of p.cells) {
        const key = Vec.key(build.dimensionId, build.frame.cell(c));
        const set = this.cellIndex.get(key);
        if (!set) continue;
        set.delete(build.id);
        if (set.size === 0) this.cellIndex.delete(key);
      }
    }
  }

  private saveIds(): void {
    Safe.setWorldProperty(Props.BUILD_IDS, JSON.stringify([...this.builds.keys()]));
  }
}

export const store = new Store();
