// Decides whether a frame is a valid place for a construction and which cells are in the way (spec section 8)
import { LiquidType, type Block, type Dimension, type Player } from "@minecraft/server";
import { Safe, type CellPos } from "../helpers/safe.js";
import { Vec } from "../helpers/vec.js";
import { store } from "../store.js";
import type { LocalCell } from "../world/dimensions.js";
import type { Frame } from "../world/frame.js";

export type Reason = "quota" | "height" | "unreadable" | "uneven" | "undiggable" | "blocked" | "overlap";

export interface SiteCheck {
  readonly ok: boolean;
  readonly reason?: Reason;
  readonly badCells: readonly CellPos[];
}

// Decides whether a frame is a valid place for a construction and which cells are in the way
export class SiteValidator {
  private static readonly REASON_ORDER: readonly Reason[] = ["quota", "height", "unreadable", "uneven", "undiggable", "blocked", "overlap"];
  private static readonly DIGGABLE_TAGS = ["dirt", "sand", "gravel", "grass"];
  private static readonly DIGGABLE_TYPES = new Set([
    "minecraft:dirt",
    "minecraft:grass_block",
    "minecraft:coarse_dirt",
    "minecraft:podzol",
    "minecraft:mycelium",
    "minecraft:dirt_with_roots",
    "minecraft:mud",
    "minecraft:clay",
    "minecraft:sand",
    "minecraft:red_sand",
    "minecraft:gravel",
    "minecraft:moss_block",
    "minecraft:snow",
    "minecraft:farmland",
    "minecraft:grass_path",
  ]);

  // Full validation. Cheap checks first; every bad cell is collected for the red outlines.
  public validate(frame: Frame, dimension: Dimension, player: Player | undefined): SiteCheck {
    const { volume, footprint, stake, ladder, corners } = frame.dims;
    const reasons = new Set<Reason>();
    const badCells: CellPos[] = [];

    if (player && store.unfinishedOf(player.id)) reasons.add("quota");

    const box = frame.volumeBox();
    if (!Safe.inHeightRange(dimension, box.min.y) || !Safe.inHeightRange(dimension, box.max.y)) return { ok: false, reason: "height", badCells };

    // Read the whole volume once
    const cells = new Map<string, Block>();
    for (let u = volume.uMin; u <= volume.uMax; u++) {
      for (let v = volume.vMin; v <= volume.vMax; v++) {
        for (let y = volume.yMin; y <= volume.yMax; y++) {
          const b = Safe.block(dimension, frame.cell({ u, v, y }));
          if (b) cells.set(`${u}|${v}|${y}`, b);
          else reasons.add("unreadable");
        }
      }
    }
    const at = (c: LocalCell): Block | undefined => cells.get(`${c.u}|${c.v}|${c.y}`);

    // Flat ground under the footprint, the stake and the ladder
    const groundCells: LocalCell[] = [];
    for (let u = footprint.uMin; u <= footprint.uMax; u++) for (let v = footprint.vMin; v <= footprint.vMax; v++) groundCells.push({ u, v, y: -1 });
    groundCells.push({ u: stake.u, v: stake.v, y: -1 }, { u: ladder.u, v: ladder.v, y: -1 });
    for (const c of groundCells) {
      const b = at(c);
      if (b && !this.isSolidGround(b)) {
        reasons.add("uneven");
        badCells.push(frame.cell(c));
      }
    }

    // Diggable holes
    for (const corner of corners) {
      const c = { u: corner.u, v: corner.v, y: -1 };
      const b = at(c);
      if (b && this.isSolidGround(b) && !this.isDiggable(b)) {
        reasons.add("undiggable");
        badCells.push(frame.cell(c));
      }
    }

    // Free space from y=0 up over the whole volume
    for (let u = volume.uMin; u <= volume.uMax; u++) {
      for (let v = volume.vMin; v <= volume.vMax; v++) {
        for (let y = 0; y <= volume.yMax; y++) {
          const b = at({ u, v, y });
          if (b && !b.isAir) {
            reasons.add("blocked");
            badCells.push(frame.cell({ u, v, y }));
          }
        }
      }
    }

    // No overlap with another build
    for (const other of store.all()) {
      if (other.dimensionId === dimension.id && Vec.boxesOverlap(box, other.frame.volumeBox())) {
        reasons.add("overlap");
        break;
      }
    }

    const reason = SiteValidator.REASON_ORDER.find((r) => reasons.has(r));
    return reason ? { ok: false, reason, badCells } : { ok: true, badCells };
  }

  private isSolidGround(block: Block): boolean {
    try {
      if (block.isAir || block.isLiquid) return false;
      return !block.canBeDestroyedByLiquidSpread(LiquidType.Water); // plants, snow layers, torches are not ground
    } catch {
      return false;
    }
  }

  private isDiggable(block: Block): boolean {
    try {
      if (block.typeId === "minecraft:bedrock" || block.typeId.startsWith("scoutcamp:")) return false;
      if (SiteValidator.DIGGABLE_TYPES.has(block.typeId)) return true;
      return SiteValidator.DIGGABLE_TAGS.some((tag) => block.hasTag(tag));
    } catch {
      return false;
    }
  }
}
