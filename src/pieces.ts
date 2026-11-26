// World-side operations on pieces: are the cells free, place a piece, remove a piece, is it still intact.
import { BlockPermutation, ItemStack, LiquidType, type Block, type Dimension, type Vector3 } from "@minecraft/server";
import { carry } from "./carry.js";
import { Blocks, BlockStates, Items } from "./ids.js";
import {
  applyContribution,
  deckHas,
  deckIsEmpty,
  deckStatesFromRecord,
  deckStatesToRecord,
  emptyDeck,
  nailOfBoard,
  yawOfFacing,
  type DeckStates,
  type Facing,
  type Piece,
} from "./layout.js";
import { safeGetBlock, type CellPos } from "./safe.js";
import type { Build } from "./store.js";

export type PlaceResult = "ok" | "blocked" | "unreadable";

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

export function isAddonBlock(block: Block): boolean {
  return block.typeId.startsWith("scoutcamp:");
}

export function readDeck(block: Block, fallbackFacing: Facing): DeckStates | undefined {
  if (block.typeId !== Blocks.DECK) return undefined;
  try {
    return deckStatesFromRecord(block.permutation.getAllStates(), fallbackFacing);
  } catch {
    return undefined;
  }
}

function setDeck(block: Block, states: DeckStates): boolean {
  try {
    if (deckIsEmpty(states)) {
      block.setType("minecraft:air");
    } else {
      block.setPermutation(BlockPermutation.resolve(Blocks.DECK, deckStatesToRecord(states)));
    }
    return true;
  } catch (e) {
    console.warn(`[scoutcamp] setDeck: ${String(e)}`);
    return false;
  }
}

function setPost(block: Block, part: "buried" | "middle"): boolean {
  try {
    block.setPermutation(BlockPermutation.resolve(Blocks.POST, { [BlockStates.PART]: part }));
    return true;
  } catch (e) {
    console.warn(`[scoutcamp] setPost: ${String(e)}`);
    return false;
  }
}

function setAir(block: Block): void {
  try {
    block.setType("minecraft:air");
  } catch (e) {
    console.warn(`[scoutcamp] setAir: ${String(e)}`);
  }
}

// Vanilla ladder state: the direction its front faces (away from the wall). The wall is the post at +u.
export function ladderFacingDirection(facing: Facing): number {
  // facing_direction: 2 = north, 3 = south, 4 = west, 5 = east. The ladder faces -u (left of the build).
  switch (facing) {
    case "north": // right = east → faces west
      return 4;
    case "east": // right = south → faces north
      return 2;
    case "south": // right = west → faces east
      return 5;
    case "west": // right = north → faces south
      return 3;
  }
}

export function placeLadderBlock(block: Block, facing: Facing): boolean {
  try {
    block.setPermutation(BlockPermutation.resolve(Blocks.LADDER, { facing_direction: ladderFacingDirection(facing) }));
    return true;
  } catch (e) {
    console.warn(`[scoutcamp] placeLadder: ${String(e)}`);
    return false;
  }
}

interface CellRead {
  cell: CellPos;
  block: Block;
}

function readCells(build: Build, piece: Piece): CellRead[] | undefined {
  const dim = build.dimension();
  if (!dim) return undefined;
  const out: CellRead[] = [];
  for (const c of piece.cells) {
    const cell = build.frame.cell(c);
    const block = safeGetBlock(dim, cell);
    if (!block) return undefined;
    out.push({ cell, block });
  }
  return out;
}

// Can the piece be placed? Deck cells may already hold this build's deck block; other cells must be free.
export function canPlace(build: Build, piece: Piece): PlaceResult {
  const reads = readCells(build, piece);
  if (!reads) return "unreadable";
  for (const { block } of reads) {
    if (piece.deck) {
      const deck = readDeck(block, build.data.facing);
      if (deck) {
        if (deckHas(deck, piece.deck)) return "blocked"; // already there
        continue;
      }
    }
    if (!isFreeCell(block)) return "blocked";
  }
  return "ok";
}

// Writes the piece's blocks. Assumes canPlace returned "ok" in this same tick.
export function writePiece(build: Build, piece: Piece): boolean {
  const reads = readCells(build, piece);
  if (!reads) return false;
  const facing = build.data.facing;
  let ok = true;
  for (const { cell, block } of reads) {
    const localY = cell.y - build.data.origin.y;
    switch (piece.kind) {
      case "stake":
        try {
          block.setType(Blocks.STAKE);
        } catch {
          ok = false;
        }
        break;
      case "post":
        if (localY < 2) ok = setPost(block, localY < 0 ? "buried" : "middle") && ok;
        else if (piece.deck) ok = setDeck(block, applyContribution(readDeck(block, facing) ?? emptyDeck(facing), piece.deck, true)) && ok;
        break;
      case "ladder":
        ok = placeLadderBlock(block, facing) && ok;
        break;
      case "hole":
        setAir(block);
        break;
      default:
        if (piece.deck) ok = setDeck(block, applyContribution(readDeck(block, facing) ?? emptyDeck(facing), piece.deck, true)) && ok;
    }
  }
  return ok;
}

// Removes the piece's blocks (all its cells, or only its states when the cell is shared). Returns false if unreadable.
export function erasePiece(build: Build, piece: Piece): boolean {
  const reads = readCells(build, piece);
  if (!reads) return false;
  const facing = build.data.facing;
  for (const { cell, block } of reads) {
    const localY = cell.y - build.data.origin.y;
    switch (piece.kind) {
      case "stake":
        if (block.typeId === Blocks.STAKE) setAir(block);
        break;
      case "post":
        if (localY < 2) {
          if (block.typeId === Blocks.POST) setAir(block);
        } else {
          const deck = readDeck(block, facing);
          if (deck && piece.deck) setDeck(block, applyContribution(deck, piece.deck, false));
        }
        break;
      case "ladder":
        if (block.typeId === Blocks.LADDER) setAir(block);
        break;
      case "hole":
        break;
      default:
        if (piece.deck) {
          const deck = readDeck(block, facing);
          if (deck) setDeck(block, applyContribution(deck, piece.deck, false));
        }
    }
  }
  return true;
}

// Does the world still contain the piece? undefined = cells unreadable (leave the build alone).
export function isIntact(build: Build, piece: Piece): boolean | undefined {
  if (piece.kind === "tent") return undefined; // the tent module checks the entity
  const reads = readCells(build, piece);
  if (!reads) return undefined;
  const facing = build.data.facing;
  for (const { cell, block } of reads) {
    const localY = cell.y - build.data.origin.y;
    switch (piece.kind) {
      case "stake":
        if (block.typeId !== Blocks.STAKE) return false;
        break;
      case "hole":
        // dug, or already holding this build's post
        if (!(block.isAir || block.typeId === Blocks.POST)) return false;
        break;
      case "post":
        if (localY < 2) {
          if (block.typeId !== Blocks.POST) return false;
        } else {
          const deck = readDeck(block, facing);
          if (!deck || !piece.deck || !deckHas(deck, piece.deck)) return false;
        }
        break;
      case "ladder":
        if (block.typeId !== Blocks.LADDER) return false;
        break;
      default: {
        const deck = readDeck(block, facing);
        if (!deck || !piece.deck || !deckHas(deck, piece.deck)) return false;
      }
    }
  }
  return true;
}

// Returns what a removed piece gives back, at the piece's center. Nails are lost.
export function dropReturns(build: Build, piece: Piece): void {
  const dim = build.dimension();
  if (!dim || !piece.returns) return;
  const at = build.frame.point(piece.center);
  if (piece.returns === Items.LONG_LOG) {
    carry.spawnGroundLog(dim, { x: at.x, y: Math.floor(at.y) + 0.1, z: at.z }, yawOfFacing(build.data.facing) + (piece.kind === "beam" ? 90 : 0));
    return;
  }
  spawnItemAt(dim, piece.returns, 1, at);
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

// A board and its nail come off together (the nails are lost)
export function piecesRemovedWith(piece: Piece, build: Build): Piece[] {
  const out = [piece];
  if (piece.kind === "board") {
    const nail = nailOfBoard(piece);
    if (nail && build.isPlaced(nail.id)) out.unshift(nail);
  }
  return out;
}
