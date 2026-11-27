// Decides whether a frame is a valid place for a construction and which cells are in the way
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

export class SiteValidator {
  private static readonly REASON_ORDER: readonly Reason[] = ["quota", "height", "unreadable", "uneven", "undiggable", "blocked", "overlap"];
  private static readonly DIGGABLE = new Set([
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

  // Cheap checks first; every bad cell is collected for the red outlines
  public validate(frame: Frame, dimension: Dimension, player: Player | undefined): SiteCheck {
    const { volume, footprint, stake, ladder, corners } = frame.dims;
    const reasons = new Set<Reason>();
    const badCells: CellPos[] = [];
    if (player && store.unfinishedOf(player.id)) reasons.add("quota");

    const box = frame.volumeBox();
    if (!Safe.inHeightRange(dimension, box.min.y) || !Safe.inHeightRange(dimension, box.max.y)) return { ok: false, reason: "height", badCells };

    const cells = new Map<string, Block>();
    for (let u = volume.uMin; u <= volume.uMax; u++)
      for (let v = volume.vMin; v <= volume.vMax; v++)
        for (let y = volume.yMin; y <= volume.yMax; y++) {
          const b = Safe.block(dimension, frame.cell({ u, v, y }));
          if (b) cells.set(`${u}|${v}|${y}`, b);
          else reasons.add("unreadable");
        }
    const at = (c: LocalCell) => cells.get(`${c.u}|${c.v}|${c.y}`);
    const flag = (reason: Reason, c: LocalCell) => {
      reasons.add(reason);
      badCells.push(frame.cell(c));
    };

    // Flat ground under the footprint, the stake and the ladder
    const groundCells: LocalCell[] = [
      { u: stake.u, v: stake.v, y: -1 },
      { u: ladder.u, v: ladder.v, y: -1 },
    ];
    for (let u = footprint.uMin; u <= footprint.uMax; u++) for (let v = footprint.vMin; v <= footprint.vMax; v++) groundCells.push({ u, v, y: -1 });
    for (const c of groundCells) {
      const b = at(c);
      if (b && !this.isSolidGround(b)) flag("uneven", c);
    }
    for (const corner of corners) {
      const c = { u: corner.u, v: corner.v, y: -1 };
      const b = at(c);
      if (b && this.isSolidGround(b) && !this.isDiggable(b)) flag("undiggable", c);
    }
    // Free space from y=0 up over the whole volume
    for (let u = volume.uMin; u <= volume.uMax; u++)
      for (let v = volume.vMin; v <= volume.vMax; v++) for (let y = 0; y <= volume.yMax; y++) if (at({ u, v, y })?.isAir === false) flag("blocked", { u, v, y });
    if (store.all().some((other) => other.data.dimension === dimension.id && Vec.boxesOverlap(box, other.frame.volumeBox()))) reasons.add("overlap");

    const reason = SiteValidator.REASON_ORDER.find((r) => reasons.has(r));
    return reason ? { ok: false, reason, badCells } : { ok: true, badCells };
  }

  // Plants, snow layers and torches are not ground
  private isSolidGround(block: Block): boolean {
    try {
      return !block.isAir && !block.isLiquid && !block.canBeDestroyedByLiquidSpread(LiquidType.Water);
    } catch {
      return false;
    }
  }

  private isDiggable(block: Block): boolean {
    try {
      if (block.typeId === "minecraft:bedrock" || block.typeId.startsWith("scoutcamp:")) return false;
      return SiteValidator.DIGGABLE.has(block.typeId) || ["dirt", "sand", "gravel", "grass"].some((tag) => block.hasTag(tag));
    } catch {
      return false;
    }
  }
}
