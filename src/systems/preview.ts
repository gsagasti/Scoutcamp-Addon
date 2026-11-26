// Plan preview (spec section 8): site validation, the footprint outline while holding the plan, and staking.
import { system, world, LiquidType, type Block, type Dimension, type Player } from "@minecraft/server";
import { Config } from "../util/config.js";
import { hud } from "./hud.js";
import { Items, Particles } from "../util/ids.js";
import { CORNERS, FOOTPRINT, Frame, LADDER_U, LADDER_V, STAKE_CELL, VOLUME, boxesOverlap, facingFromYaw, type LocalCell } from "../domain/layout.js";
import { Inventory } from "../util/inventory.js";
import { store } from "../domain/store.js";
import { Safe, type CellPos } from "../util/safe.js";
import { Text, Keys } from "../util/text.js";

export type Reason = "quota" | "height" | "unreadable" | "uneven" | "undiggable" | "blocked" | "overlap";

export interface SiteCheck {
  readonly ok: boolean;
  readonly reason?: Reason;
  readonly badCells: readonly CellPos[];
}

// Decides whether a frame is a valid place for a build and which cells are in the way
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
  validate(frame: Frame, dimension: Dimension, player: Player | undefined): SiteCheck {
    const reasons = new Set<Reason>();
    const badCells: CellPos[] = [];

    if (player && store.unfinishedOf(player.id)) reasons.add("quota");

    const box = frame.volumeBox();
    if (!Safe.inHeightRange(dimension, box.min.y) || !Safe.inHeightRange(dimension, box.max.y)) return { ok: false, reason: "height", badCells };

    // Read the whole volume once
    const cells = new Map<string, Block>();
    for (let u = VOLUME.uMin; u <= VOLUME.uMax; u++) {
      for (let v = VOLUME.vMin; v <= VOLUME.vMax; v++) {
        for (let y = VOLUME.yMin; y <= VOLUME.yMax; y++) {
          const b = Safe.block(dimension, frame.cell({ u, v, y }));
          if (b) cells.set(`${u}|${v}|${y}`, b);
          else reasons.add("unreadable");
        }
      }
    }
    const at = (c: LocalCell): Block | undefined => cells.get(`${c.u}|${c.v}|${c.y}`);

    // Flat ground under the footprint, the stake and the ladder
    const groundCells: LocalCell[] = [];
    for (let u = FOOTPRINT.uMin; u <= FOOTPRINT.uMax; u++) for (let v = FOOTPRINT.vMin; v <= FOOTPRINT.vMax; v++) groundCells.push({ u, v, y: -1 });
    groundCells.push({ u: STAKE_CELL.u, v: STAKE_CELL.v, y: -1 }, { u: LADDER_U, v: LADDER_V, y: -1 });
    for (const c of groundCells) {
      const b = at(c);
      if (b && !this.isSolidGround(b)) {
        reasons.add("uneven");
        badCells.push(frame.cell(c));
      }
    }

    // Diggable holes
    for (const corner of CORNERS) {
      const c = { u: corner.u, v: corner.v, y: -1 };
      const b = at(c);
      if (b && this.isSolidGround(b) && !this.isDiggable(b)) {
        reasons.add("undiggable");
        badCells.push(frame.cell(c));
      }
    }

    // Free space from y=0 up over the whole volume
    for (let u = VOLUME.uMin; u <= VOLUME.uMax; u++) {
      for (let v = VOLUME.vMin; v <= VOLUME.vMax; v++) {
        for (let y = 0; y <= VOLUME.yMax; y++) {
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
      if (other.dimensionId === dimension.id && boxesOverlap(box, other.frame.volumeBox())) {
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

export class Preview {
  private readonly validator = new SiteValidator();

  start(): void {
    system.runInterval(() => Safe.guarded("preview.tick", () => this.tick()), Config.PREVIEW_INTERVAL_TICKS);
  }

  // Where the stake would go for what the player is looking at: the air block above the targeted block
  candidateFrame(player: Player): Frame | undefined {
    try {
      const hit = player.getBlockFromViewDirection({ maxDistance: Config.PREVIEW_RAY_MAX_DISTANCE, includeLiquidBlocks: false, includePassableBlocks: false });
      if (!hit) return undefined;
      const b = hit.block.location;
      return new Frame({ x: Math.floor(b.x), y: Math.floor(b.y) + 1, z: Math.floor(b.z) }, facingFromYaw(player.getRotation().y));
    } catch {
      return undefined;
    }
  }

  // The player used the plan: validate again from scratch and stake if the site is good
  tryStake(player: Player): void {
    const frame = this.candidateFrame(player);
    if (!frame) return this.refuse(player, "no_target");
    const dim = player.dimension;
    const check = this.validator.validate(frame, dim, player);
    if (!check.ok) return this.refuse(player, check.reason ?? "blocked");

    const build = store.create(dim.id, frame, player.id);
    if (!build.place(build.layout.stake, player)) {
      store.remove(build.id);
      return;
    }
    Inventory.consumeHeld(player, Items.PLAN);
    Text.send(player, Text.t(Keys.MSG_STAKED));
  }

  private refuse(player: Player, reason: string): void {
    Text.send(player, Text.t(Keys.BAR_PREVIEW_BAD, Text.t(Keys.REASON(reason))));
    hud.denied(player);
  }

  private tick(): void {
    for (const player of world.getAllPlayers()) {
      if (player.isValid && Safe.mainhand(player)?.typeId === Items.PLAN) this.showFor(player);
    }
  }

  private showFor(player: Player): void {
    const frame = this.candidateFrame(player);
    if (!frame) {
      Text.actionBar(player, Text.t(Keys.BAR_STEP(1)));
      return;
    }
    const check = this.validator.validate(frame, player.dimension, player);
    const color = check.ok ? Particles.GREEN : Particles.RED;
    hud.drawBox(player, frame.worldBox({ uMin: VOLUME.uMin, uMax: VOLUME.uMax + 1, vMin: VOLUME.vMin, vMax: VOLUME.vMax + 1, yMin: 0.02, yMax: 0.02 }), color);
    hud.drawBox(player, frame.worldBox({ uMin: FOOTPRINT.uMin, uMax: FOOTPRINT.uMax + 1, vMin: FOOTPRINT.vMin, vMax: FOOTPRINT.vMax + 1, yMin: 0.02, yMax: 0.02 }), color);
    hud.drawBox(player, frame.worldBox({ uMin: STAKE_CELL.u + 0.3, uMax: STAKE_CELL.u + 0.7, vMin: STAKE_CELL.v + 0.3, vMax: STAKE_CELL.v + 0.7, yMin: 0, yMax: 0.8 }), color);
    for (const cell of check.badCells.slice(0, 12)) {
      hud.drawBox(player, { min: { x: cell.x, y: cell.y, z: cell.z }, max: { x: cell.x + 1, y: cell.y + 1, z: cell.z + 1 } }, Particles.RED);
    }
    if (check.ok) Text.actionBar(player, Text.t(Keys.BAR_PREVIEW_OK));
    else Text.actionBar(player, Text.t(Keys.BAR_PREVIEW_BAD, Text.t(Keys.REASON(check.reason ?? "blocked"))));
  }
}

export const preview = new Preview();
