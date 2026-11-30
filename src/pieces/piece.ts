// Base class of every piece. A piece knows its cells, what it consumes and returns, how it is written to and
// erased from the world, and whether it is still there. The Build drives it; subclasses implement the per-cell work.
import { LiquidType, type Block } from "@minecraft/server";
import type { Build } from "../build.js";
import { Safe, type CellPos } from "../helpers/safe.js";
import { Sounds, type SoundSpec } from "../ids.js";
import type { LocalBox, LocalCell } from "../world/dimensions.js";

export type PieceKind = "stake" | "hole" | "post" | "beam" | "lash" | "joist" | "ladder" | "board" | "nail" | "tent";
export type PlaceResult = "ok" | "blocked" | "unreadable";

export interface CellRead {
  readonly local: LocalCell;
  readonly cell: CellPos;
  readonly block: Block;
}

export abstract class Piece {
  public abstract readonly kind: PieceKind;
  public readonly consumes: string | undefined = undefined; // item used up when placed
  public readonly unitsConsumed: number = 1; // how many of it (nails: three per board)
  public readonly tool: string | undefined = undefined; // item that must be in hand instead of the consumed one (the hammer)
  public readonly returns: string | undefined = undefined; // item given back when removed
  // The item to hold to place this piece
  public get heldItem(): string | undefined {
    return this.tool ?? this.consumes;
  }

  public readonly countedFromWorld: boolean = false; // holes and ladders: the world says whether they are placed
  public readonly sequential: boolean = false; // boards and nails: within the step only the first pending one is marked and placeable
  public readonly needsAim: boolean = true; // false for the tent: using the item anywhere near the build is enough
  public readonly sound: SoundSpec = Sounds.PLACE_WOOD;

  constructor(
    public readonly id: string,
    public readonly step: number,
    public readonly cells: readonly LocalCell[],
    public readonly center: LocalCell,
  ) {}

  // Air, or a plant/snow layer that water would wash away
  public static isFree(block: Block): boolean {
    try {
      if (block.isAir) return true;
      if (block.isLiquid || block.typeId.startsWith("scoutcamp:")) return false;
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

  // Step used for the disassembly order (nails override this to count with their board)
  public get effectiveStep(): number {
    return this.step;
  }

  // Pieces that come off together with this one, this one last
  public removedWith(build: Build): Piece[] {
    void build;
    return [this];
  }

  // Fractional local box for the particle outline
  public outline(): LocalBox | undefined {
    if (this.cells.length === 0) return undefined;
    const us = this.cells.map((c) => c.u);
    const vs = this.cells.map((c) => c.v);
    const ys = this.cells.map((c) => c.y);
    return { uMin: Math.min(...us), uMax: Math.max(...us) + 1, vMin: Math.min(...vs), vMax: Math.max(...vs) + 1, yMin: Math.min(...ys), yMax: Math.max(...ys) + 1 };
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

  public canPlace(build: Build): PlaceResult {
    const reads = this.readCells(build);
    if (!reads) return "unreadable";
    return reads.every((r) => this.cellIsFree(r, build)) ? "ok" : "blocked";
  }

  protected cellIsFree(r: CellRead, build: Build): boolean {
    void build;
    return Piece.isFree(r.block);
  }

  // Writes the piece into the world. Assumes canPlace returned "ok" in this same tick.
  public write(build: Build): boolean {
    const reads = this.readCells(build);
    return reads !== undefined && reads.map((r) => this.writeCell(r, build)).every(Boolean);
  }

  // Removes the piece from the world (all its cells, or only its states where the cell is shared)
  public erase(build: Build): boolean {
    const reads = this.readCells(build);
    if (!reads) return false;
    for (const r of reads) this.eraseCell(r, build);
    return true;
  }

  // undefined = cells unreadable (leave the build alone)
  public isIntact(build: Build): boolean | undefined {
    const reads = this.readCells(build);
    return reads && reads.every((r) => this.cellIsIntact(r, build));
  }

  // Debug "skip": put the piece in no matter what the player did
  public force(build: Build): boolean {
    return this.canPlace(build) === "ok" && this.write(build);
  }

  public dropReturns(build: Build): void {
    const dim = build.dimension();
    if (dim && this.returns) Safe.spawnItem(dim, this.returns, 1, build.frame.point(this.center));
  }

  protected abstract writeCell(r: CellRead, build: Build): boolean;
  protected abstract eraseCell(r: CellRead, build: Build): void;
  protected abstract cellIsIntact(r: CellRead, build: Build): boolean;
}
