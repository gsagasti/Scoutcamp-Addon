// The states of one scoutcamp:deck block (the platform layer). Pieces add and remove their contribution;
// an empty cell becomes air again.
import { BlockPermutation, type Block } from "@minecraft/server";
import { Blocks, BlockStates } from "../ids.js";
import { Frame, type Facing } from "./frame.js";

export type JoistState = "none" | "center" | "offset";
export type JointState = "none" | "vneg" | "vpos"; // post tip, with its half-lap notch facing the outer side (-v or +v)

// Pixel stacking inside the deck layer: beam 1-7, joist 7-12, boards 12-16, nails 16-17
export const DeckPx = { BEAM_BOTTOM: 1, BEAM_TOP: 7, JOIST_TOP: 12, BOARD_TOP: 16, NAIL_TOP: 17 } as const;

// What a piece contributes to a deck cell
export interface DeckContribution {
  readonly joint?: JointState;
  readonly beam?: boolean;
  readonly lashed?: boolean;
  readonly joist?: JoistState;
  readonly planksBit?: number; // 1 = board A, 2 = board B
  readonly nailedBit?: number; // 1 = A, 2 = B
}

export class DeckCell {
  constructor(
    public joint: JointState,
    public beam: boolean,
    public lashed: boolean,
    public joist: JoistState,
    public planks: number,
    public nailed: number,
    public facing: Facing,
  ) {}

  public static empty(facing: Facing): DeckCell {
    return new DeckCell("none", false, false, "none", 0, 0, facing);
  }

  // undefined when the block is not a deck block or its states have an unexpected shape
  public static fromBlock(block: Block, fallbackFacing: Facing): DeckCell | undefined {
    if (block.typeId !== Blocks.DECK) return undefined;
    try {
      const r = block.permutation.getAllStates();
      const joint = r[BlockStates.JOINT];
      const beam = r[BlockStates.BEAM];
      const lashed = r[BlockStates.LASHED];
      const joist = r[BlockStates.JOIST];
      const planks = r[BlockStates.PLANKS];
      const nailed = r[BlockStates.NAILED];
      const facing = r[BlockStates.FACING];
      if (joint !== "none" && joint !== "vneg" && joint !== "vpos") return undefined;
      if (typeof beam !== "boolean" || typeof lashed !== "boolean") return undefined;
      if (joist !== "none" && joist !== "center" && joist !== "offset") return undefined;
      if (typeof planks !== "number" || typeof nailed !== "number") return undefined;
      return new DeckCell(joint, beam, lashed, joist, planks, nailed, Frame.isFacing(facing) ? facing : fallbackFacing);
    } catch {
      return undefined;
    }
  }

  public get isEmpty(): boolean {
    return this.joint === "none" && !this.beam && !this.lashed && this.joist === "none" && this.planks === 0 && this.nailed === 0;
  }

  public has(c: DeckContribution): boolean {
    if (c.joint !== undefined && this.joint !== c.joint) return false;
    if (c.beam !== undefined && !this.beam) return false;
    if (c.lashed !== undefined && !this.lashed) return false;
    if (c.joist !== undefined && this.joist !== c.joist) return false;
    if (c.planksBit !== undefined && (this.planks & c.planksBit) === 0) return false;
    if (c.nailedBit !== undefined && (this.nailed & c.nailedBit) === 0) return false;
    return true;
  }

  public add(c: DeckContribution): this {
    if (c.joint !== undefined) this.joint = c.joint;
    if (c.beam !== undefined) this.beam = true;
    if (c.lashed !== undefined) this.lashed = true;
    if (c.joist !== undefined) this.joist = c.joist;
    if (c.planksBit !== undefined) this.planks |= c.planksBit;
    if (c.nailedBit !== undefined) this.nailed |= c.nailedBit;
    return this;
  }

  public remove(c: DeckContribution): this {
    if (c.joint !== undefined) this.joint = "none";
    if (c.beam !== undefined) this.beam = false;
    if (c.lashed !== undefined) this.lashed = false;
    if (c.joist !== undefined) this.joist = "none";
    if (c.planksBit !== undefined) this.planks &= ~c.planksBit;
    if (c.nailedBit !== undefined) this.nailed &= ~c.nailedBit;
    return this;
  }

  // Writes the cell to the world: a deck permutation, or air when nothing is left
  public applyTo(block: Block): boolean {
    try {
      if (this.isEmpty) {
        block.setType("minecraft:air");
        return true;
      }
      block.setPermutation(
        BlockPermutation.resolve(Blocks.DECK, {
          [BlockStates.JOINT]: this.joint,
          [BlockStates.BEAM]: this.beam,
          [BlockStates.LASHED]: this.lashed,
          [BlockStates.JOIST]: this.joist,
          [BlockStates.PLANKS]: this.planks,
          [BlockStates.NAILED]: this.nailed,
          [BlockStates.FACING]: this.facing,
        }),
      );
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] deck permutation: ${String(e)}`);
      return false;
    }
  }
}
