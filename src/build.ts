// A Build is one construction in progress: where it stands, which layout it follows, which pieces are placed,
// and the operations on it (place, remove, sync with the world).
import type { Dimension, Player } from "@minecraft/server";
import { Safe, type CellPos } from "./helpers/safe.js";
import { Sound } from "./helpers/sound.js";
import { Keys, Text } from "./helpers/text.js";
import { Items, Sounds } from "./ids.js";
import type { Layout } from "./layouts/layout.js";
import type { Piece } from "./pieces/piece.js";
import { store } from "./store.js";
import { hud } from "./systems/hud.js";
import { Frame, type Facing } from "./world/frame.js";

export interface BuildData {
  id: string;
  layout: string;
  dimension: string;
  origin: CellPos;
  facing: Facing;
  owner: string;
  placed: string[];
  complete: boolean;
  tentEntity?: string;
}

export interface StepProgress {
  step: number; // 1..stepCount, or stepCount + 1 when everything is placed
  done: number;
  total: number;
}

export class Build {
  public readonly frame: Frame;
  private readonly placedSet: Set<string>;

  constructor(
    public readonly data: BuildData,
    public readonly layout: Layout,
  ) {
    this.frame = new Frame(data.origin, data.facing, layout.dims);
    this.placedSet = new Set(data.placed);
  }

  public get id(): string {
    return this.data.id;
  }

  public get dimensionId(): string {
    return this.data.dimension;
  }

  public dimension(): Dimension | undefined {
    return Safe.dimension(this.data.dimension);
  }

  // ---- state ----

  public isPlaced(pieceId: string): boolean {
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

  public placedPieces(): Piece[] {
    return this.layout.pieces.filter((p) => this.placedSet.has(p.id));
  }

  public get isFinished(): boolean {
    return this.progress().step > this.layout.stepCount;
  }

  // The current step is the first one with a pending piece, so removing a piece moves the build back
  public progress(): StepProgress {
    for (let step = 1; step <= this.layout.stepCount; step++) {
      const pieces = this.layout.ofStep(step);
      const done = pieces.filter((p) => this.placedSet.has(p.id)).length;
      if (done < pieces.length) return { step, done, total: pieces.length };
    }
    return { step: this.layout.stepCount + 1, done: 1, total: 1 };
  }

  public currentStep(): number {
    return this.progress().step;
  }

  public pendingPieces(step: number): Piece[] {
    return this.layout.ofStep(step).filter((p) => !this.placedSet.has(p.id));
  }

  // The latest placed step, as the disassembly order sees it (nails count with their board)
  public highestEffectiveStep(): { step: number; kind: string } {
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
  public piecesAt(cell: CellPos): Piece[] {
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

  public toJSON(): string {
    return JSON.stringify(this.data);
  }

  // ---- operations ----

  // Writes the piece into the world and records it. Tells the actor when the spot is blocked.
  public place(piece: Piece, actor?: Player): boolean {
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
  public remove(piece: Piece, actor?: Player): void {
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
      Safe.spawnItem(dim, Items.PLAN, 1, this.frame.point(stake.center));
      Sound.at(dim, this.frame.point(stake.center), Sounds.PLACE_WOOD);
    }
    store.remove(this.id);
    if (actor) Text.send(actor, Text.t(Keys.MSG_PLAN_RETURNED));
  }

  // Debug: erase every placed piece from the world and forget the build. Also sweeps any addon block left in
  // the build's cells and the tent entity, so a build that lost track of its pieces still comes out clean.
  public destroy(): void {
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
  public syncWithWorld(actor?: Player): boolean {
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
      if (dim) Safe.spawnItem(dim, Items.PLAN, 1, this.frame.point(this.layout.stake.center));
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
  public forceStep(operator?: Player): number {
    const before = this.progress();
    if (before.step > this.layout.stepCount) return 0;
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
    const complete = this.isFinished;
    const justFinished = complete && !this.data.complete;
    this.data.complete = complete;
    store.save(this);
    if (justFinished) hud.announceFinished(this, actor);
    else hud.announceChange(this, before, actor);
  }
}
