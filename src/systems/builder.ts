// Using items on a build: which build, which step, which pending piece the player is aiming at, what gets
// consumed. Also the periodic audit that keeps the saved state in line with the world.
import { system, world, type Block, type Dimension, type ItemStack, type Player, type RawMessage, type Vector3 } from "@minecraft/server";
import type { Build } from "../build.js";
import { Inventory } from "../helpers/inventory.js";
import { Safe } from "../helpers/safe.js";
import { Sound } from "../helpers/sound.js";
import { Keys, Text } from "../helpers/text.js";
import { Vec } from "../helpers/vec.js";
import { Blocks, Items, Sounds } from "../ids.js";
import { Layouts } from "../layouts/registry.js";
import { NailPiece } from "../pieces/nail.js";
import type { Piece } from "../pieces/piece.js";
import { store } from "../store.js";
import { book } from "./book.js";
import { carry } from "./carry.js";
import { hud } from "./hud.js";
import { preview } from "./preview.js";

export class Builder {
  private readonly lastUseTick = new Map<string, number>();
  private audits = 0;

  public start(): void {
    world.afterEvents.itemUse.subscribe((ev) => Safe.guarded("builder.itemUse", () => ev.source.isValid && this.handleUse(ev.source, ev.itemStack)));
    world.afterEvents.playerInteractWithBlock.subscribe((ev) => {
      Safe.guarded("builder.interactBlock", () => {
        if (!ev.player.isValid) return;
        if (ev.beforeItemStack) this.handleUse(ev.player, ev.beforeItemStack);
        else if (ev.block.typeId === Blocks.STAKE) this.showStatus(ev.player, ev.block);
      });
    });
    // Holes dug and ladders placed or removed by vanilla means: re-count the affected build at once
    world.afterEvents.playerBreakBlock.subscribe((ev) => Safe.guarded("builder.afterBreak", () => this.syncAt(ev.block, ev.player)));
    world.afterEvents.playerPlaceBlock.subscribe((ev) => Safe.guarded("builder.afterPlace", () => this.syncAt(ev.block, ev.player)));
    // Damage that bypasses the player: explosions spare the pieces; pistons are re-checked right after moving
    world.beforeEvents.explosion.subscribe((ev) =>
      Safe.guarded("builder.explosion", () => ev.setImpactedBlocks(ev.getImpactedBlocks().filter((b) => !b.typeId.startsWith("scoutcamp:")))),
    );
    world.afterEvents.pistonActivate.subscribe((ev) =>
      Safe.guarded("builder.piston", () => [ev.block.location, ...ev.piston.getAttachedBlocksLocations()].forEach((at) => this.syncCell(ev.dimension, at))),
    );
    system.runInterval(() => Safe.guarded("builder.audit", () => this.audit()), 40);
  }

  private syncAt(block: Block, player: Player): void {
    this.syncCell(block.dimension, block.location, player);
  }

  private syncCell(dimension: Dimension, at: Vector3, player?: Player): void {
    for (const build of store.buildsAt(dimension.id, Vec.floor(at)))
      system.run(() => Safe.guarded("builder.sync", () => void build.syncWithWorld(player?.isValid ? player : undefined)));
  }

  // Water, /fill and whatever else leaves no event: builds with players near are compared with the world every
  // 2 s while in progress and every 20 s once finished
  private audit(): void {
    this.audits++;
    for (const build of store.all()) if ((!build.data.complete || this.audits % 10 === 0) && hud.playersNear(build, 48).length > 0) build.syncWithWorld();
  }

  private nearestBuild(player: Player): Build | undefined {
    return store.nearest(player.dimension.id, player.location, 14, true);
  }

  // Both itemUse (air) and playerInteractWithBlock (block) can fire for one click: handle the first only
  private handleUse(player: Player, item: ItemStack): void {
    if (!item.typeId.startsWith("scoutcamp:") || this.lastUseTick.get(player.id) === system.currentTick) return;
    this.lastUseTick.set(player.id, system.currentTick);
    const layout = Layouts.byPlan(item.typeId);
    if (layout) return preview.tryStake(player, layout);
    if (item.typeId === Items.GOLDEN_BOOK) return book.open(player);

    const build = this.nearestBuild(player);
    if (!build) return this.refuse(player, Text.t(Keys.MSG_NO_BUILD_NEAR));
    const step = build.progress().step;
    if (step > build.layout.stepCount) return;
    if (build.layout.stepItem(step) !== item.typeId) return this.refuse(player, Text.t(Keys.MSG_WRONG_STEP, Text.t(Keys.STEP_NAME(build.layout.id, step))));
    const pending = build.pendingPieces(step);
    if (pending.some((p) => p instanceof NailPiece) && Inventory.count(player, Items.NAIL) < NailPiece.PER_BOARD) return this.refuse(player, Text.t(Keys.MSG_NEED_NAILS));
    const candidates = pending.filter((p) => !(p instanceof NailPiece) || build.isPlaced(p.boardId)).slice(0, pending[0]?.sequential ? 1 : undefined);
    const piece = candidates[0]?.needsAim === false ? candidates[0] : this.pickByAim(player, build, candidates);
    if (!piece) return this.refuse(player, Text.t(Keys.MSG_TOO_FAR));
    this.placeWithMaterials(build, piece, player);
  }

  private refuse(player: Player, why: RawMessage): void {
    Text.send(player, why);
    Sound.to(player, Sounds.DENIED);
  }

  public placeWithMaterials(build: Build, piece: Piece, player: Player): void {
    if (!build.place(piece, player)) return;
    switch (piece.consumes) {
      case undefined:
        break;
      case Items.LONG_LOG:
        if (!carry.consumeCarriedLog(player)) Inventory.consumeHeld(player, Items.LONG_LOG);
        break;
      case Items.NAIL:
        Inventory.remove(player, Items.NAIL, NailPiece.PER_BOARD);
        Inventory.wearHammer(player);
        break;
      default:
        Inventory.consumeHeld(player, piece.consumes);
    }
  }

  // The pending piece closest to the player's line of sight: up to 6 blocks, cut at the first block hit, 3 blocks of tolerance
  public pickByAim(player: Player, build: Build, candidates: Piece[]): Piece | undefined {
    let head: Vector3;
    let dir: Vector3;
    let maxD = 6;
    try {
      head = player.getHeadLocation();
      dir = player.getViewDirection();
      const hit = player.getBlockFromViewDirection({ maxDistance: 6, includePassableBlocks: false, includeLiquidBlocks: false });
      if (hit)
        maxD = Math.min(maxD, Vec.distance(head, { x: hit.block.x + hit.faceLocation.x, y: hit.block.y + hit.faceLocation.y, z: hit.block.z + hit.faceLocation.z }) + 0.75);
    } catch {
      return undefined;
    }
    let best: Piece | undefined;
    let bestD = 3;
    for (const piece of candidates) {
      const c = build.frame.point(piece.center);
      for (let d = 0; d <= maxD; d += 0.25) {
        const dist = Vec.distance(c, { x: head.x + dir.x * d, y: head.y + dir.y * d, z: head.z + dir.z * d });
        if (dist >= bestD) continue;
        bestD = dist;
        best = piece;
      }
    }
    return best;
  }

  // Empty-hand click on the stake: repeat the step, what is missing and the recipe
  private showStatus(player: Player, stakeBlock: Block): void {
    const build = store.buildsAt(stakeBlock.dimension.id, stakeBlock.location)[0];
    if (!build) return;
    const p = build.progress();
    if (p.step > build.layout.stepCount) return Text.send(player, Text.t(Keys.BAR_DONE(build.layout.id)));
    Text.send(player, Text.t(Keys.MSG_STATUS, `${p.step}/${build.layout.stepCount}`, Text.t(Keys.STEP_NAME(build.layout.id, p.step)), `${p.done}/${p.total}`));
    const need = build.layout.stepItem(p.step);
    if (!need) return;
    Text.send(player, Text.t(Keys.MSG_STATUS_NEED, Text.itemName(need), Text.recipeOf(need)));
    if (need === Items.NAIL) Text.send(player, Text.t(Keys.MSG_STATUS_NEED, Text.itemName(Items.HAMMER), Text.recipeOf(Items.HAMMER)));
  }
}

export const builder = new Builder();
