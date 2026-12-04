// One construction in progress: where it stands, which layout it follows, which pieces are placed, and the
// operations on it (place, remove, sync with the world).
import type { Dimension, Player } from "@minecraft/server";
import { Safe, type CellPos } from "@/helpers/safe";
import { Sound } from "@/helpers/sound";
import { Keys, Text } from "@/helpers/text";
import { Sounds } from "@/ids";
import type { Layout } from "@/layouts/layout";
import { type Piece } from "@/pieces";
import { progress } from "@/progress";
import { store } from "@/store";
import { hud } from "@/systems/hud";
import { Frame, type Facing } from "@/world/frame";

export interface BuildData {
  id: string;
  layout: string;
  dimension: string;
  origin: CellPos;
  facing: Facing;
  owner: string;
  placed: string[];
  complete: boolean;
  recorded?: boolean; // the owner's Golden Book already counts this construction as finished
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

  public dimension(): Dimension | undefined {
    return Safe.dimension(this.data.dimension);
  }

  public isPlaced(pieceId: string): boolean {
    return this.placedSet.has(pieceId);
  }

  private setPlaced(pieceId: string, on: boolean): boolean {
    if (on === this.placedSet.has(pieceId)) return false;
    if (on) this.placedSet.add(pieceId);
    else this.placedSet.delete(pieceId);
    this.data.placed = [...this.placedSet];
    return true;
  }

  // The owner's Golden Book caught up with this finished build (when they were offline at the time)
  public markRecorded(): void {
    this.data.recorded = true;
    store.save(this);
  }

  public placedPieces(): Piece[] {
    return this.layout.pieces.filter((p) => this.placedSet.has(p.id));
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

  public pendingPieces(step: number): Piece[] {
    return this.layout.ofStep(step).filter((p) => !this.placedSet.has(p.id));
  }

  // The latest placed step as the disassembly order sees it (nails count with their board)
  public highestEffectiveStep(): { step: number; kind: string } {
    let step = 0;
    let kind = "stake";
    for (const p of this.placedPieces()) {
      if (p.effectiveStep <= step) continue;
      step = p.effectiveStep;
      kind = p.kind === "nail" ? "board" : p.kind;
    }
    return { step, kind };
  }

  // Pieces (placed or not) that occupy a world cell
  public piecesAt(cell: CellPos): Piece[] {
    return this.layout.pieces.filter((p) =>
      p.cells.some((c) => {
        const w = this.frame.cell(c);
        return w.x === cell.x && w.y === cell.y && w.z === cell.z;
      }),
    );
  }

  public toJSON(): string {
    return JSON.stringify(this.data);
  }

  // Writes the piece into the world and records it. Tells the actor when the spot is blocked.
  public place(piece: Piece, actor?: Player): boolean {
    const before = this.progress();
    const result = piece.canPlace(this);
    if (result !== "ok" || !piece.write(this)) {
      if (actor) {
        if (result !== "ok") Text.send(actor, Text.t(result === "blocked" ? Keys.MSG_BLOCKED : Keys.MSG_CANNOT_PLACE_HERE));
        Sound.to(actor, Sounds.DENIED);
      }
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
    if (piece === this.layout.stake) return this.cancel(actor);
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
    this.layout.stake.erase(this);
    this.layout.stake.dropReturns(this);
    const dim = this.dimension();
    if (dim) Sound.at(dim, this.frame.point(this.layout.stake.center), Sounds.PLACE_WOOD);
    store.remove(this.data.id);
    if (actor) Text.send(actor, Text.t(Keys.MSG_PLAN_RETURNED));
  }

  // Debug: erase every placed piece and forget the build. Also sweeps any addon block left in the build's
  // cells and the tent entity, so a build that lost track of its pieces still comes out clean.
  public destroy(): void {
    for (const p of [...this.layout.pieces].reverse()) if (this.isPlaced(p.id)) p.erase(this);
    this.layout.tent?.erase(this);
    const dim = this.dimension();
    if (dim) {
      for (const c of this.layout.pieces.flatMap((p) => p.cells)) {
        const block = Safe.block(dim, this.frame.cell(c));
        if (block?.typeId.startsWith("scoutcamp:")) Safe.guarded("destroy.sweep", () => block.setType("minecraft:air"));
      }
    }
    store.remove(this.data.id);
  }

  // Compares the saved state with the world. Holes and ladders are counted from the world; other missing
  // pieces (explosions, pistons, water, /fill: anything that bypasses the player) are given up as lost and
  // the players near are told. Unreadable cells leave the build untouched.
  public syncWithWorld(actor?: Player): boolean {
    const before = this.progress();
    let changed = false;
    const lost: Piece[] = [];
    for (const piece of this.layout.pieces) {
      if (!piece.countedFromWorld && !this.isPlaced(piece.id)) continue; // not placed and not counted: nothing to read
      if (piece === this.layout.stake && this.data.complete) continue; // off the ground while the tent stands
      const intact = piece.isIntact(this);
      if (intact === undefined) continue;
      if (piece.countedFromWorld) {
        if (this.setPlaced(piece.id, intact)) changed = true;
      } else if (!intact && this.isPlaced(piece.id)) {
        // The stake is the handle to cancel a build and the tent only comes down by hand: if something took
        // them away (/kill, /fill), put them back
        if ((piece === this.layout.stake || piece === this.layout.tent) && piece.canPlace(this) === "ok" && piece.write(this)) {
          store.save(this); // a tent that came back has a new entity id
          continue;
        }
        if (piece === this.layout.tent) piece.erase(this); // forgets the entity and brings the stake back
        this.setPlaced(piece.id, false);
        lost.push(piece);
        changed = true;
      }
    }
    // Nothing left in the world and no stake to break: the build is gone, the plan goes back to the ground
    if (this.placedSet.size === 0 || (!this.isPlaced(this.layout.stake.id) && !this.data.complete)) {
      this.layout.stake.dropReturns(this);
      store.remove(this.data.id);
      return true;
    }
    if (lost.length > 0) hud.announceLost(this, lost);
    if (!changed) return false;
    const after = this.progress();
    const dim = this.dimension();
    if (actor && dim && after.step === before.step && after.done > before.done) Sound.at(dim, actor.location, this.layout.ofStep(after.step)[0]?.sound ?? Sounds.PLACE_WOOD);
    this.afterChange(before, actor);
    return true;
  }

  // Debug "skip": every pending piece of the current step goes in, no materials needed
  public forceStep(operator?: Player): number {
    const before = this.progress();
    if (before.step > this.layout.stepCount) return 0;
    let n = 0;
    for (const piece of this.pendingPieces(before.step)) {
      if (!piece.force(this)) continue;
      this.setPlaced(piece.id, true);
      n++;
    }
    this.afterChange(before, operator);
    return n;
  }

  // Shared epilogue after any change: keep the complete flag honest, persist, tell the players, and the first
  // time it is finished write it in the owner's Golden Book
  private afterChange(before: StepProgress, actor?: Player): void {
    const justFinished = !this.data.complete && this.progress().step > this.layout.stepCount;
    this.data.complete = this.progress().step > this.layout.stepCount;
    if (justFinished && !this.data.recorded) this.data.recorded = progress.recordFinished(this.data.owner, this.layout);
    store.save(this);
    if (justFinished) hud.announceFinished(this, actor);
    else hud.announceChange(this, before, actor);
  }
}
