// Base class of every piece of a construction. A piece knows its cells, what it consumes and returns, how it is
// written to and erased from the world, and how to tell whether it is still there. The Build drives it.
import { LiquidType, type Block } from "@minecraft/server";
import type { Build } from "../build.js";
import { Safe, type CellPos } from "../helpers/safe.js";
import { Sounds, type SoundSpec } from "../ids.js";
import type { LocalBox, LocalCell } from "../world/dimensions.js";

export type PieceKind = "stake" | "hole" | "post" | "beam" | "lash" | "joist" | "ladder" | "board" | "nail" | "tent";
export type PlaceResult = "ok" | "blocked" | "unreadable";

// One cell of a piece, read from the world
export interface CellRead {
  readonly local: LocalCell;
  readonly cell: CellPos;
  readonly block: Block;
}

export abstract class Piece {
  public abstract readonly kind: PieceKind;
  public readonly consumes: string | undefined = undefined; // item used up when the piece is placed
  public readonly returns: string | undefined = undefined; // item given back when it is removed
  public readonly countedFromWorld: boolean = false; // holes and ladders: the world says whether they are "placed"
  public readonly sound: SoundSpec = Sounds.PLACE_WOOD;

  constructor(
    public readonly id: string,
    public readonly step: number,
    public readonly cells: readonly LocalCell[],
    public readonly center: LocalCell,
  ) {}

  // Air, or a plant/snow layer that water would wash away (spec: "aire o planta reemplazable")
  public static isFree(block: Block): boolean {
    try {
      if (block.isAir) return true;
      if (block.isLiquid) return false;
      if (block.typeId.startsWith("scoutcamp:")) return false;
      return block.canBeDestroyedByLiquidSpread(LiquidType.Water);
    } catch {
      return false;
    }
  }

  protected static setAir(block: Block): boolean {
    try {
      block.setType("minecraft:air");
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] setAir: ${String(e)}`);
      return false;
    }
  }

  // Step used for the disassembly order (nails come off with their board)
  public get effectiveStep(): number {
    return this.step;
  }

  // Pieces that come off together with this one, this one last
  public removedWith(build: Build): Piece[] {
    void build;
    return [this];
  }

  // Fractional local box of the piece, for the particle outlines (spec section 8)
  public outline(): LocalBox | undefined {
    if (this.cells.length === 0) return undefined;
    let uMin = Infinity;
    let uMax = -Infinity;
    let vMin = Infinity;
    let vMax = -Infinity;
    let yMin = Infinity;
    let yMax = -Infinity;
    for (const c of this.cells) {
      uMin = Math.min(uMin, c.u);
      uMax = Math.max(uMax, c.u + 1);
      vMin = Math.min(vMin, c.v);
      vMax = Math.max(vMax, c.v + 1);
      yMin = Math.min(yMin, c.y);
      yMax = Math.max(yMax, c.y + 1);
    }
    return { uMin, uMax, vMin, vMax, yMin, yMax };
  }

  // All cells read safely; undefined when any of them cannot be read
  protected readCells(build: Build): CellRead[] | undefined {
    const dim = build.dimension();
    if (!dim) return undefined;
    const out: CellRead[] = [];
    for (const local of this.cells) {
      const cell = build.frame.cell(local);
      const block = Safe.block(dim, cell);
      if (!block) return undefined;
      out.push({ local, cell, block });
    }
    return out;
  }

  // Can the piece go into the world right now?
  public canPlace(build: Build): PlaceResult {
    const reads = this.readCells(build);
    if (!reads) return "unreadable";
    for (const r of reads) if (!this.cellIsFree(r, build)) return "blocked";
    return "ok";
  }

  protected cellIsFree(r: CellRead, build: Build): boolean {
    void build;
    return Piece.isFree(r.block);
  }

  // Writes the piece into the world. Assumes canPlace returned "ok" in this same tick.
  public write(build: Build): boolean {
    const reads = this.readCells(build);
    if (!reads) return false;
    let ok = true;
    for (const r of reads) ok = this.writeCell(r, build) && ok;
    return ok;
  }

  // Removes the piece from the world (all its cells, or only its states where the cell is shared)
  public erase(build: Build): boolean {
    const reads = this.readCells(build);
    if (!reads) return false;
    for (const r of reads) this.eraseCell(r, build);
    return true;
  }

  // Is the piece still in the world? undefined = cells unreadable (leave the build alone)
  public isIntact(build: Build): boolean | undefined {
    const reads = this.readCells(build);
    if (!reads) return undefined;
    for (const r of reads) if (!this.cellIsIntact(r, build)) return false;
    return true;
  }

  // Debug "skip": put the piece in no matter what the player did
  public force(build: Build): boolean {
    return this.canPlace(build) === "ok" && this.write(build);
  }

  // Gives the material back at the piece's center
  public dropReturns(build: Build): void {
    const dim = build.dimension();
    if (!dim || !this.returns) return;
    Safe.spawnItem(dim, this.returns, 1, build.frame.point(this.center));
  }

  protected abstract writeCell(r: CellRead, build: Build): boolean;
  protected abstract eraseCell(r: CellRead, build: Build): void;
  protected abstract cellIsIntact(r: CellRead, build: Build): boolean;
}
