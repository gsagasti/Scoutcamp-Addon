// Plan preview (section 8): footprint outline while holding the plan, site validation, and staking.
import { system, world, LiquidType, type Block, type Dimension, type Player } from "@minecraft/server";
import { Config } from "./config.js";
import { Items, Particles, Sounds } from "./ids.js";
import {
  CORNERS,
  FOOTPRINT,
  Frame,
  LADDER_U,
  LADDER_V,
  STAKE_CELL,
  VOLUME,
  boxesOverlap,
  facingFromYaw,
  pieceById,
  type LocalCell,
} from "./layout.js";
import { pieces } from "./build.js";
import { drawBox, denied } from "./hud.js";
import { playSoundAt } from "./sound.js";
import { guarded, inHeightRange, safeGetBlock, safeGetMainhand, type CellPos } from "./safe.js";
import { store } from "./store.js";
import { Keys, sendMessage, setActionBar, t } from "./text.js";

export type Reason = "quota" | "height" | "unreadable" | "uneven" | "undiggable" | "blocked" | "overlap";
const REASON_ORDER: readonly Reason[] = ["quota", "height", "unreadable", "uneven", "undiggable", "blocked", "overlap"];

export interface SiteCheck {
  ok: boolean;
  reason?: Reason;
  badCells: CellPos[];
}

const DIGGABLE_TAGS = ["dirt", "sand", "gravel", "grass"];
const DIGGABLE_TYPES = new Set([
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

function isSolidGround(block: Block): boolean {
  try {
    if (block.isAir || block.isLiquid) return false;
    if (block.canBeDestroyedByLiquidSpread(LiquidType.Water)) return false; // plants, snow layers, torches...
    return true;
  } catch {
    return false;
  }
}

function isDiggable(block: Block): boolean {
  try {
    if (block.typeId === "minecraft:bedrock" || block.typeId.startsWith("scoutcamp:")) return false;
    if (DIGGABLE_TYPES.has(block.typeId)) return true;
    return DIGGABLE_TAGS.some((tag) => block.hasTag(tag));
  } catch {
    return false;
  }
}

// Full validation of a candidate site. Cheap checks first; every bad cell is collected for the red outlines.
export function checkSite(frame: Frame, dimension: Dimension, player: Player | undefined): SiteCheck {
  const reasons = new Set<Reason>();
  const badCells: CellPos[] = [];

  if (player && store.unfinishedOf(player.id)) reasons.add("quota");

  const box = frame.volumeBox();
  if (!inHeightRange(dimension, box.min.y) || !inHeightRange(dimension, box.max.y)) {
    reasons.add("height");
    return { ok: false, reason: "height", badCells };
  }

  // Read the whole volume once
  const cells = new Map<string, Block>();
  let unreadable = false;
  for (let u = VOLUME.uMin; u <= VOLUME.uMax; u++) {
    for (let v = VOLUME.vMin; v <= VOLUME.vMax; v++) {
      for (let y = VOLUME.yMin; y <= VOLUME.yMax; y++) {
        const w = frame.cell({ u, v, y });
        const b = safeGetBlock(dimension, w);
        if (!b) {
          unreadable = true;
          continue;
        }
        cells.set(`${u}|${v}|${y}`, b);
      }
    }
  }
  if (unreadable) reasons.add("unreadable");
  const at = (c: LocalCell): Block | undefined => cells.get(`${c.u}|${c.v}|${c.y}`);

  // Flat ground under the footprint, the stake and the ladder
  const groundCells: LocalCell[] = [];
  for (let u = FOOTPRINT.uMin; u <= FOOTPRINT.uMax; u++) for (let v = FOOTPRINT.vMin; v <= FOOTPRINT.vMax; v++) groundCells.push({ u, v, y: -1 });
  groundCells.push({ u: STAKE_CELL.u, v: STAKE_CELL.v, y: -1 });
  groundCells.push({ u: LADDER_U, v: LADDER_V, y: -1 });
  for (const c of groundCells) {
    const b = at(c);
    if (b && !isSolidGround(b)) {
      reasons.add("uneven");
      badCells.push(frame.cell(c));
    }
  }

  // Diggable holes
  for (const corner of CORNERS) {
    const c = { u: corner.u, v: corner.v, y: -1 };
    const b = at(c);
    if (b && isSolidGround(b) && !isDiggable(b)) {
      reasons.add("undiggable");
      badCells.push(frame.cell(c));
    }
  }

  // Free space from y=0 to y=5 over the whole volume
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
    if (other.dimensionId !== dimension.id) continue;
    if (boxesOverlap(box, other.frame.volumeBox())) {
      reasons.add("overlap");
      break;
    }
  }

  const reason = REASON_ORDER.find((r) => reasons.has(r));
  return reason ? { ok: false, reason, badCells } : { ok: true, badCells };
}

// Where the stake would go for what the player is looking at: the air block above the targeted block
export function candidateFrame(player: Player): Frame | undefined {
  try {
    const hit = player.getBlockFromViewDirection({ maxDistance: Config.PREVIEW_RAY_MAX_DISTANCE, includeLiquidBlocks: false, includePassableBlocks: false });
    if (!hit) return undefined;
    const b = hit.block.location;
    const origin: CellPos = { x: Math.floor(b.x), y: Math.floor(b.y) + 1, z: Math.floor(b.z) };
    return new Frame(origin, facingFromYaw(player.getRotation().y));
  } catch {
    return undefined;
  }
}

export class Preview {
  start(): void {
    system.runInterval(() => guarded("preview.tick", () => this.tick()), Config.PREVIEW_INTERVAL_TICKS);
  }

  private tick(): void {
    for (const player of world.getAllPlayers()) {
      if (!player.isValid) continue;
      if (safeGetMainhand(player)?.typeId !== Items.PLAN) continue;
      this.showFor(player);
    }
  }

  private showFor(player: Player): void {
    const frame = candidateFrame(player);
    if (!frame) {
      setActionBar(player, t(Keys.BAR_STEP(1)));
      return;
    }
    const check = checkSite(frame, player.dimension, player);
    const color = check.ok ? Particles.GREEN : Particles.RED;
    const ground = frame.worldBox({ uMin: VOLUME.uMin, uMax: VOLUME.uMax + 1, vMin: VOLUME.vMin, vMax: VOLUME.vMax + 1, yMin: 0.02, yMax: 0.02 });
    drawBox(player, ground, color);
    const footprint = frame.worldBox({ uMin: FOOTPRINT.uMin, uMax: FOOTPRINT.uMax + 1, vMin: FOOTPRINT.vMin, vMax: FOOTPRINT.vMax + 1, yMin: 0.02, yMax: 0.02 });
    drawBox(player, footprint, color);
    const stake = frame.worldBox({ uMin: STAKE_CELL.u + 0.3, uMax: STAKE_CELL.u + 0.7, vMin: STAKE_CELL.v + 0.3, vMax: STAKE_CELL.v + 0.7, yMin: 0, yMax: 0.8 });
    drawBox(player, stake, color);
    let drawn = 0;
    for (const cell of check.badCells) {
      if (drawn++ >= 12) break;
      drawBox(player, { min: { x: cell.x, y: cell.y, z: cell.z }, max: { x: cell.x + 1, y: cell.y + 1, z: cell.z + 1 } }, Particles.RED);
    }
    if (check.ok) setActionBar(player, t(Keys.BAR_PREVIEW_OK));
    else setActionBar(player, t(Keys.BAR_PREVIEW_BAD, t(Keys.REASON(check.reason ?? "blocked"))));
  }

  // The player used the plan: validate again from scratch and stake if the site is good.
  tryStake(player: Player): void {
    const frame = candidateFrame(player);
    if (!frame) {
      sendMessage(player, t(Keys.BAR_PREVIEW_BAD, t(Keys.REASON("no_target"))));
      denied(player);
      return;
    }
    const dim = player.dimension;
    const check = checkSite(frame, dim, player);
    if (!check.ok) {
      sendMessage(player, t(Keys.BAR_PREVIEW_BAD, t(Keys.REASON(check.reason ?? "blocked"))));
      denied(player);
      return;
    }
    const stakeBlock = safeGetBlock(dim, frame.origin);
    if (!stakeBlock) {
      denied(player);
      return;
    }
    const build = store.add({
      id: store.nextId(),
      dimension: dim.id,
      origin: frame.origin,
      facing: frame.facing,
      owner: player.id,
      placed: [],
      complete: false,
    });
    const stake = pieceById("stake");
    if (!stake) return;
    const before = build.progress();
    if (!pieces.place(build, stake, player)) {
      store.remove(build.id);
      denied(player);
      return;
    }
    if (!pieces.consumeHeldItem(player, Items.PLAN)) {
      // creative or odd state: keep going, the plan simply was not consumed
    }
    playSoundAt(dim, frame.origin, Sounds.PLACE_WOOD);
    sendMessage(player, t(Keys.MSG_STAKED));
    pieces.afterChange(build, before, player);
  }
}

export const preview = new Preview();
