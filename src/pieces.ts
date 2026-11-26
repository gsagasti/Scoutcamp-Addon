// The pieces of the build. Each kind is a class that knows its cells, what it consumes and returns, how it is
// written to and erased from the world, and how to tell whether it is still there. The Build (store.ts) drives them.
import { BlockPermutation, ItemStack, LiquidType, type Block, type Dimension, type Vector3 } from "@minecraft/server";
import { carry } from "./carry.js";
import { Blocks, BlockStates, Entities, Items, Sounds, type SoundSpec } from "./ids.js";
import { CORNERS, DECK_Y, FLOOR_HEIGHT, LADDER_U, LADDER_V, PX, STAKE_CELL, isFacing, range, yawOfFacing, type Facing, type LocalBox, type LocalCell } from "./layout.js";
import { getValidEntity, safeGetBlock, type CellPos } from "./safe.js";
import type { Build } from "./store.js";

export type PieceKind = "stake" | "hole" | "post" | "beam" | "lash" | "joist" | "ladder" | "board" | "nail" | "tent";
export type JoistState = "none" | "center" | "offset";
export type JointState = "none" | "pos" | "neg"; // post tip; the beam leaves it toward +u (pos) or -u (neg)
export type PlaceResult = "ok" | "blocked" | "unreadable";

// What a piece contributes to a scoutcamp:deck cell (level y=2)
export interface DeckContribution {
  readonly joint?: JointState;
  readonly beam?: boolean;
  readonly lashed?: boolean;
  readonly joist?: JoistState;
  readonly planksBit?: number; // 1 = A, 2 = B
  readonly nailedBit?: number; // 1 = A, 2 = B
}

// Air, or a plant/snow layer that water would wash away (spec: "aire o planta reemplazable")
export function isFreeCell(block: Block): boolean {
  try {
    if (block.isAir) return true;
    if (block.isLiquid) return false;
    if (block.typeId.startsWith("scoutcamp:")) return false;
    return block.canBeDestroyedByLiquidSpread(LiquidType.Water);
  } catch {
    return false;
  }
}

function setAir(block: Block): boolean {
  try {
    block.setType("minecraft:air");
    return true;
  } catch (e) {
    console.warn(`[scoutcamp] setAir: ${String(e)}`);
    return false;
  }
}

export function spawnItemAt(dim: Dimension, itemId: string, amount: number, at: Vector3): boolean {
  try {
    dim.spawnItem(new ItemStack(itemId, amount), at);
    return true;
  } catch (e) {
    console.warn(`[scoutcamp] spawnItem ${itemId}: ${String(e)}`);
    return false;
  }
}

// The states of one scoutcamp:deck block. Pieces add and remove their contribution; an empty cell becomes air.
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

  static empty(facing: Facing): DeckCell {
    return new DeckCell("none", false, false, "none", 0, 0, facing);
  }

  // undefined when the block is not a deck block or its states have an unexpected shape
  static fromBlock(block: Block, fallbackFacing: Facing): DeckCell | undefined {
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
      if (joint !== "none" && joint !== "pos" && joint !== "neg") return undefined;
      if (typeof beam !== "boolean" || typeof lashed !== "boolean") return undefined;
      if (joist !== "none" && joist !== "center" && joist !== "offset") return undefined;
      if (typeof planks !== "number" || typeof nailed !== "number") return undefined;
      return new DeckCell(joint, beam, lashed, joist, planks, nailed, isFacing(facing) ? facing : fallbackFacing);
    } catch {
      return undefined;
    }
  }

  get isEmpty(): boolean {
    return this.joint === "none" && !this.beam && !this.lashed && this.joist === "none" && this.planks === 0 && this.nailed === 0;
  }

  has(c: DeckContribution): boolean {
    if (c.joint !== undefined && this.joint !== c.joint) return false;
    if (c.beam !== undefined && !this.beam) return false;
    if (c.lashed !== undefined && !this.lashed) return false;
    if (c.joist !== undefined && this.joist !== c.joist) return false;
    if (c.planksBit !== undefined && (this.planks & c.planksBit) === 0) return false;
    if (c.nailedBit !== undefined && (this.nailed & c.nailedBit) === 0) return false;
    return true;
  }

  add(c: DeckContribution): this {
    if (c.joint !== undefined) this.joint = c.joint;
    if (c.beam !== undefined) this.beam = true;
    if (c.lashed !== undefined) this.lashed = true;
    if (c.joist !== undefined) this.joist = c.joist;
    if (c.planksBit !== undefined) this.planks |= c.planksBit;
    if (c.nailedBit !== undefined) this.nailed |= c.nailedBit;
    return this;
  }

  remove(c: DeckContribution): this {
    if (c.joint !== undefined) this.joint = "none";
    if (c.beam !== undefined) this.beam = false;
    if (c.lashed !== undefined) this.lashed = false;
    if (c.joist !== undefined) this.joist = "none";
    if (c.planksBit !== undefined) this.planks &= ~c.planksBit;
    if (c.nailedBit !== undefined) this.nailed &= ~c.nailedBit;
    return this;
  }

  // Writes the cell to the world: a deck permutation, or air when nothing is left
  applyTo(block: Block): boolean {
    if (this.isEmpty) return setAir(block);
    try {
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

// One cell of a piece, read from the world
export interface CellRead {
  readonly local: LocalCell;
  readonly cell: CellPos;
  readonly block: Block;
}

export abstract class Piece {
  abstract readonly kind: PieceKind;
  readonly consumes: string | undefined = undefined; // item used up when the piece is placed
  readonly returns: string | undefined = undefined; // item given back when it is removed
  readonly countedFromWorld: boolean = false; // holes and ladders: the world says whether they are "placed"
  readonly sound: SoundSpec = Sounds.PLACE_WOOD;

  constructor(
    readonly id: string,
    readonly step: number,
    readonly cells: readonly LocalCell[],
    readonly center: LocalCell,
  ) {}

  // Step used for the disassembly order (nails come off with their board)
  get effectiveStep(): number {
    return this.step;
  }

  // Pieces that come off together with this one, this one last
  removedWith(build: Build): Piece[] {
    void build;
    return [this];
  }

  // Fractional local box of the piece, for the particle outlines (spec section 8)
  outline(): LocalBox | undefined {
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
      const block = safeGetBlock(dim, cell);
      if (!block) return undefined;
      out.push({ local, cell, block });
    }
    return out;
  }

  // Can the piece go into the world right now?
  canPlace(build: Build): PlaceResult {
    const reads = this.readCells(build);
    if (!reads) return "unreadable";
    for (const r of reads) if (!this.cellIsFree(r, build)) return "blocked";
    return "ok";
  }

  protected cellIsFree(r: CellRead, build: Build): boolean {
    void build;
    return isFreeCell(r.block);
  }

  // Writes the piece into the world. Assumes canPlace returned "ok" in this same tick.
  write(build: Build): boolean {
    const reads = this.readCells(build);
    if (!reads) return false;
    let ok = true;
    for (const r of reads) ok = this.writeCell(r, build) && ok;
    return ok;
  }

  // Removes the piece from the world (all its cells, or only its states where the cell is shared)
  erase(build: Build): boolean {
    const reads = this.readCells(build);
    if (!reads) return false;
    for (const r of reads) this.eraseCell(r, build);
    return true;
  }

  // Is the piece still in the world? undefined = cells unreadable (leave the build alone)
  isIntact(build: Build): boolean | undefined {
    const reads = this.readCells(build);
    if (!reads) return undefined;
    for (const r of reads) if (!this.cellIsIntact(r, build)) return false;
    return true;
  }

  // Debug "skip": put the piece in no matter what the player did
  force(build: Build): boolean {
    return this.canPlace(build) === "ok" && this.write(build);
  }

  // Gives the material back at the piece's center
  dropReturns(build: Build): void {
    const dim = build.dimension();
    if (!dim || !this.returns) return;
    spawnItemAt(dim, this.returns, 1, build.frame.point(this.center));
  }

  protected abstract writeCell(r: CellRead, build: Build): boolean;
  protected abstract eraseCell(r: CellRead, build: Build): void;
  protected abstract cellIsIntact(r: CellRead, build: Build): boolean;
}

// ---- Concrete pieces ----

export class StakePiece extends Piece {
  readonly kind = "stake";
  override readonly returns = Items.PLAN;

  constructor() {
    super("stake", 1, [STAKE_CELL], { u: STAKE_CELL.u + 0.5, v: STAKE_CELL.v + 0.5, y: 0.5 });
  }

  protected writeCell(r: CellRead): boolean {
    try {
      r.block.setType(Blocks.STAKE);
      return true;
    } catch {
      return false;
    }
  }

  protected eraseCell(r: CellRead): void {
    if (r.block.typeId === Blocks.STAKE) setAir(r.block);
  }

  protected cellIsIntact(r: CellRead): boolean {
    return r.block.typeId === Blocks.STAKE;
  }
}

// A hole the player digs. "Placed" when the ground cell is air (or already holds this build's post).
export class HolePiece extends Piece {
  readonly kind = "hole";
  override readonly countedFromWorld = true;

  constructor(index: number, corner: { u: number; v: number }) {
    super(`hole_${index}`, 2, [{ u: corner.u, v: corner.v, y: -1 }], { u: corner.u + 0.5, v: corner.v + 0.5, y: -0.5 });
  }

  override force(build: Build): boolean {
    return this.write(build); // the ground block goes away whatever it is
  }

  protected writeCell(r: CellRead): boolean {
    return setAir(r.block);
  }

  protected eraseCell(): void {
    // a hole is not filled back in
  }

  protected cellIsIntact(r: CellRead): boolean {
    return r.block.isAir || r.block.typeId === Blocks.POST;
  }
}

// A piece that lives (at least partly) in the deck layer and contributes states to scoutcamp:deck cells
export abstract class DeckPiece extends Piece {
  constructor(
    id: string,
    step: number,
    cells: readonly LocalCell[],
    center: LocalCell,
    readonly deck: DeckContribution,
  ) {
    super(id, step, cells, center);
  }

  protected deckCell(r: CellRead, build: Build): DeckCell | undefined {
    return DeckCell.fromBlock(r.block, build.data.facing);
  }

  protected override cellIsFree(r: CellRead, build: Build): boolean {
    const cell = this.deckCell(r, build);
    if (cell) return !cell.has(this.deck); // sharing a deck block is fine unless this piece is already in it
    return isFreeCell(r.block);
  }

  protected writeCell(r: CellRead, build: Build): boolean {
    const cell = this.deckCell(r, build) ?? DeckCell.empty(build.data.facing);
    return cell.add(this.deck).applyTo(r.block);
  }

  protected eraseCell(r: CellRead, build: Build): void {
    const cell = this.deckCell(r, build);
    if (cell) cell.remove(this.deck).applyTo(r.block);
  }

  protected cellIsIntact(r: CellRead, build: Build): boolean {
    const cell = this.deckCell(r, build);
    return cell !== undefined && cell.has(this.deck);
  }
}

// A long log that returns to the ground as a scoutcamp:ground_log entity
abstract class LogPiece extends DeckPiece {
  override readonly consumes = Items.LONG_LOG;
  override readonly returns = Items.LONG_LOG;

  protected abstract get dropYawOffset(): number;

  override dropReturns(build: Build): void {
    const dim = build.dimension();
    if (!dim) return;
    const at = build.frame.point(this.center);
    carry.spawnGroundLog(dim, { x: at.x, y: Math.floor(at.y) + 0.1, z: at.z }, yawOfFacing(build.data.facing) + this.dropYawOffset);
  }
}

// A post: three scoutcamp:post blocks (y=-1..1) plus the tip in the deck cell (y=2)
export class PostPiece extends LogPiece {
  readonly kind = "post";

  constructor(index: number, corner: { u: number; v: number }) {
    super(
      `post_${index}`,
      3,
      range(-1, DECK_Y).map((y) => ({ u: corner.u, v: corner.v, y })),
      { u: corner.u + 0.5, v: corner.v + 0.5, y: 1 },
      { joint: corner.u === 0 ? "pos" : "neg" }, // the beam leaves the corner toward the platform
    );
  }

  protected get dropYawOffset(): number {
    return 0;
  }

  protected override cellIsFree(r: CellRead, build: Build): boolean {
    return r.local.y < DECK_Y ? isFreeCell(r.block) : super.cellIsFree(r, build);
  }

  protected override writeCell(r: CellRead, build: Build): boolean {
    if (r.local.y >= DECK_Y) return super.writeCell(r, build);
    try {
      r.block.setPermutation(BlockPermutation.resolve(Blocks.POST, { [BlockStates.PART]: r.local.y < 0 ? "buried" : "middle" }));
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] post permutation: ${String(e)}`);
      return false;
    }
  }

  protected override eraseCell(r: CellRead, build: Build): void {
    if (r.local.y >= DECK_Y) super.eraseCell(r, build);
    else if (r.block.typeId === Blocks.POST) setAir(r.block);
  }

  protected override cellIsIntact(r: CellRead, build: Build): boolean {
    return r.local.y >= DECK_Y ? super.cellIsIntact(r, build) : r.block.typeId === Blocks.POST;
  }
}

export class BeamPiece extends LogPiece {
  readonly kind = "beam";

  constructor(v: number) {
    super(`beam_v${v}`, 4, range(0, 3).map((u) => ({ u, v, y: DECK_Y })), { u: 2, v: v + 0.5, y: DECK_Y + 0.25 }, { beam: true });
  }

  protected get dropYawOffset(): number {
    return 90;
  }

  override outline(): LocalBox | undefined {
    const b = super.outline();
    if (!b) return undefined;
    return { ...b, vMin: b.vMin + 5 / 16, vMax: b.vMax - 5 / 16, yMin: b.yMin + PX.BEAM_BOTTOM / 16, yMax: b.yMin + PX.BEAM_TOP / 16 };
  }
}

export class LashPiece extends DeckPiece {
  readonly kind = "lash";
  override readonly consumes = Items.ROPE;
  override readonly returns = Items.ROPE;
  override readonly sound = Sounds.LASH;

  constructor(index: number, corner: { u: number; v: number }) {
    super(`lash_${index}`, 5, [{ u: corner.u, v: corner.v, y: DECK_Y }], { u: corner.u + 0.5, v: corner.v + 0.5, y: DECK_Y + 0.25 }, { lashed: true });
  }

  override outline(): LocalBox | undefined {
    const b = super.outline();
    if (!b) return undefined;
    const in3 = 3 / 16;
    return { uMin: b.uMin + in3, uMax: b.uMax - in3, vMin: b.vMin + in3, vMax: b.vMax - in3, yMin: b.yMin, yMax: b.yMin + 0.5 };
  }
}

export class JoistPiece extends DeckPiece {
  readonly kind = "joist";
  override readonly consumes = Items.JOIST;
  override readonly returns = Items.JOIST;

  constructor(u: number, state: JoistState, centerU: number) {
    super(`joist_u${u}`, 6, range(0, 3).map((v) => ({ u, v, y: DECK_Y })), { u: centerU, v: 2, y: DECK_Y + 0.6 }, { joist: state });
  }

  override outline(): LocalBox | undefined {
    const b = super.outline();
    if (!b) return undefined;
    const offset = this.deck.joist === "offset" ? 0.5 : 0;
    return { ...b, uMin: b.uMin + 6 / 16 + offset, uMax: b.uMax - 6 / 16 + offset, yMin: b.yMin + PX.BEAM_TOP / 16, yMax: b.yMin + PX.JOIST_TOP / 16 };
  }
}

// A vanilla ladder the player places against the post. Counted from the world.
export class LadderPiece extends Piece {
  readonly kind = "ladder";
  override readonly consumes = Items.LADDER;
  override readonly returns = Items.LADDER;
  override readonly countedFromWorld = true;

  constructor(y: number) {
    super(`ladder_${y}`, 7, [{ u: LADDER_U, v: LADDER_V, y }], { u: LADDER_U + 0.5, v: LADDER_V + 0.5, y: y + 0.5 });
  }

  // Vanilla ladder state facing_direction: 2 north, 3 south, 4 west, 5 east = the direction its front faces.
  // The ladder leans on the post at +u, so it faces -u.
  static facingDirection(facing: Facing): number {
    switch (facing) {
      case "north":
        return 4;
      case "east":
        return 2;
      case "south":
        return 5;
      case "west":
        return 3;
    }
  }

  protected writeCell(r: CellRead, build: Build): boolean {
    try {
      r.block.setPermutation(BlockPermutation.resolve(Blocks.LADDER, { facing_direction: LadderPiece.facingDirection(build.data.facing) }));
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] ladder: ${String(e)}`);
      return false;
    }
  }

  protected eraseCell(r: CellRead): void {
    if (r.block.typeId === Blocks.LADDER) setAir(r.block);
  }

  protected cellIsIntact(r: CellRead): boolean {
    return r.block.typeId === Blocks.LADDER;
  }
}

export class BoardPiece extends DeckPiece {
  readonly kind = "board";
  override readonly consumes = Items.BOARD;
  override readonly returns = Items.BOARD;
  override readonly sound = Sounds.PLACE_BOARD;

  constructor(
    readonly v: number,
    readonly half: "a" | "b",
  ) {
    const bit = half === "a" ? 1 : 2;
    super(`board_v${v}_${half}`, 8, range(0, 3).map((u) => ({ u, v, y: DECK_Y })), { u: 2, v: v + (half === "a" ? 0.25 : 0.75), y: DECK_Y + 0.8 }, { planksBit: bit });
  }

  get nailId(): string {
    return `nail_v${this.v}_${this.half}`;
  }

  // Its nails come off with it (and are lost)
  override removedWith(build: Build): Piece[] {
    const nail = build.layout.byId(this.nailId);
    return nail && build.isPlaced(nail.id) ? [nail, this] : [this];
  }

  override outline(): LocalBox | undefined {
    return boardBox(this.cells, this.half, PX.BOARD_TOP);
  }
}

export class NailPiece extends DeckPiece {
  readonly kind = "nail";
  override readonly consumes = Items.NAIL;
  override readonly sound = Sounds.NAIL;

  constructor(
    readonly v: number,
    readonly half: "a" | "b",
  ) {
    const bit = half === "a" ? 1 : 2;
    super(`nail_v${v}_${half}`, 9, range(0, 3).map((u) => ({ u, v, y: DECK_Y })), { u: 2, v: v + (half === "a" ? 0.25 : 0.75), y: DECK_Y + 0.9 }, { nailedBit: bit });
  }

  get boardId(): string {
    return `board_v${this.v}_${this.half}`;
  }

  // For the disassembly order nails are part of their board
  override get effectiveStep(): number {
    return 8;
  }

  override outline(): LocalBox | undefined {
    return boardBox(this.cells, this.half, PX.NAIL_TOP);
  }
}

function boardBox(cells: readonly LocalCell[], half: "a" | "b", topPx: number): LocalBox | undefined {
  const first = cells[0];
  if (!first) return undefined;
  const vMin = first.v + (half === "a" ? 0 : 0.5);
  return { uMin: 0, uMax: 4, vMin, vMax: vMin + 0.5, yMin: first.y + PX.JOIST_TOP / 16, yMax: first.y + topPx / 16 };
}

// The tent: an entity on the finished platform. While it stands the stake is taken off the ground.
export class TentPiece extends Piece {
  readonly kind = "tent";
  override readonly consumes = Items.ROLLED_TENT;
  override readonly returns = Items.ROLLED_TENT;
  static readonly HEIGHT = 3; // ridge above the floor, in blocks

  constructor() {
    super("tent", 10, [], { u: 2, v: 2, y: FLOOR_HEIGHT + 1 });
  }

  ridge(build: Build): Vector3 {
    return build.frame.platformCenter(FLOOR_HEIGHT + TentPiece.HEIGHT);
  }

  // The model's ridge runs along its z axis; the build's forward yaw would align it with v, and we want it
  // along u so the open ends face the ladder side: hence the extra 90 degrees.
  yaw(build: Build): number {
    return yawOfFacing(build.data.facing) + 90;
  }

  override canPlace(build: Build): PlaceResult {
    const dim = build.dimension();
    if (!dim || !safeGetBlock(dim, this.ridge(build))) return "unreadable";
    return this.isIntact(build) ? "blocked" : "ok";
  }

  override write(build: Build): boolean {
    const dim = build.dimension();
    if (!dim) return false;
    const yaw = this.yaw(build);
    try {
      const entity = dim.spawnEntity(Entities.TENT, this.ridge(build), { initialRotation: yaw });
      entity.setRotation({ x: 0, y: yaw });
      build.data.tentEntity = entity.id;
    } catch (e) {
      console.warn(`[scoutcamp] spawn tent: ${String(e)}`);
      return false;
    }
    build.layout.stake.erase(build); // the stake has done its job; it is still recorded as placed
    return true;
  }

  override erase(build: Build): boolean {
    const id = build.data.tentEntity;
    const entity = id ? getValidEntity(id) : undefined;
    if (entity) {
      try {
        entity.remove();
      } catch {
        // gone already
      }
    }
    build.data.tentEntity = undefined;
    const stake = build.layout.stake;
    if (stake.canPlace(build) === "ok") stake.write(build); // disassembly goes back through the steps
    return true;
  }

  override isIntact(build: Build): boolean {
    const id = build.data.tentEntity;
    if (!id) return false;
    const e = getValidEntity(id);
    return e !== undefined && e.typeId === Entities.TENT;
  }

  override dropReturns(build: Build): void {
    const dim = build.dimension();
    if (!dim) return;
    spawnItemAt(dim, Items.ROLLED_TENT, 1, build.frame.platformCenter(FLOOR_HEIGHT + 1));
  }

  protected writeCell(): boolean {
    return true;
  }
  protected eraseCell(): void {
    // no cells
  }
  protected cellIsIntact(): boolean {
    return true;
  }
}

// All the pieces of the small tent, in build order. Geometry lives only here and in layout.ts.
export class Layout {
  readonly pieces: readonly Piece[];
  readonly stake: StakePiece;
  readonly tent: TentPiece;
  private readonly byIdMap: ReadonlyMap<string, Piece>;

  constructor() {
    this.stake = new StakePiece();
    this.tent = new TentPiece();
    const pieces: Piece[] = [this.stake];
    CORNERS.forEach((c, i) => pieces.push(new HolePiece(i, c)));
    CORNERS.forEach((c, i) => pieces.push(new PostPiece(i, c)));
    for (const v of [0, 3]) pieces.push(new BeamPiece(v));
    CORNERS.forEach((c, i) => pieces.push(new LashPiece(i, c)));
    pieces.push(new JoistPiece(0, "center", 0.5), new JoistPiece(1, "offset", 2.0), new JoistPiece(3, "center", 3.5));
    for (const y of range(0, 2)) pieces.push(new LadderPiece(y));
    for (const v of range(0, 3)) for (const half of ["a", "b"] as const) pieces.push(new BoardPiece(v, half));
    for (const v of range(0, 3)) for (const half of ["a", "b"] as const) pieces.push(new NailPiece(v, half));
    pieces.push(this.tent);
    this.pieces = pieces;
    this.byIdMap = new Map(pieces.map((p) => [p.id, p]));
  }

  byId(id: string): Piece | undefined {
    return this.byIdMap.get(id);
  }

  ofStep(step: number): Piece[] {
    return this.pieces.filter((p) => p.step === step);
  }
}

export const layout = new Layout();
