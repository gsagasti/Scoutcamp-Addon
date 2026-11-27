// Using items on a build: which build, which step, which pending piece the player is aiming at, what gets
// consumed. Also the periodic audit that keeps the saved state in line with the world.
import { system, world, type Block, type ItemStack, type Player, type RawMessage, type Vector3 } from "@minecraft/server";
import type { Build } from "../build.js";
import { Config } from "../config.js";
import { Inventory } from "../helpers/inventory.js";
import { Safe } from "../helpers/safe.js";
import { Vec } from "../helpers/vec.js";
import { Keys, Text } from "../helpers/text.js";
import { Blocks, Items } from "../ids.js";
import { NailPiece } from "../pieces/nail.js";
import type { Piece } from "../pieces/piece.js";
import { store } from "../store.js";
import { carry } from "./carry.js";
import { hud } from "./hud.js";
import { preview } from "./preview.js";

export class Builder {
  private static readonly USE_RANGE_TO_BUILD = 14; // a build counts as "near" when the player is within this distance of its center
  private readonly lastUseTick = new Map<string, number>();

  public start(): void {
    world.afterEvents.itemUse.subscribe((ev) => {
      Safe.guarded("builder.itemUse", () => {
        if (ev.source.isValid) this.handleUse(ev.source, ev.itemStack);
      });
    });

    world.afterEvents.playerInteractWithBlock.subscribe((ev) => {
      Safe.guarded("builder.interactBlock", () => {
        if (!ev.player.isValid) return;
        const item = ev.beforeItemStack;
        if (item) this.handleUse(ev.player, item);
        else if (ev.block.typeId === Blocks.STAKE) this.showStatus(ev.player, ev.block);
      });
    });

    if (Config.LADDER_PLAN_B) this.subscribeLadderPlanB();

    // Holes dug and ladders placed or removed by vanilla means: re-count the affected build at once
    world.afterEvents.playerBreakBlock.subscribe((ev) => Safe.guarded("builder.afterBreak", () => this.syncAt(ev.block, ev.player)));
    world.afterEvents.playerPlaceBlock.subscribe((ev) => Safe.guarded("builder.afterPlace", () => this.syncAt(ev.block, ev.player)));

    system.runInterval(() => Safe.guarded("builder.audit", () => this.audit()), Config.AUDIT_INTERVAL_TICKS);
  }

  // Plan B (spec section 11): the script places the ladder when the item is used near a marked cell
  private subscribeLadderPlanB(): void {
    world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
      Safe.guarded("builder.ladderPlanB", () => {
        if (ev.itemStack?.typeId !== Items.LADDER) return;
        const build = this.nearestBuild(ev.player);
        if (!build || build.layout.stepItem(build.currentStep()) !== Items.LADDER) return;
        const piece = this.pickByAim(ev.player, build, build.pendingPieces(build.currentStep()));
        if (!piece) return;
        ev.cancel = true;
        const id = ev.player.id;
        Safe.defer("builder.ladderPlanB.place", () => {
          const p = Safe.player(id);
          if (p) this.placeWithMaterials(build, piece, p);
        });
      });
    });
  }

  private syncAt(block: Block, player: Player): void {
    for (const build of store.buildsAt(block.dimension.id, block.location)) {
      system.run(() => Safe.guarded("builder.sync", () => void build.syncWithWorld(player.isValid ? player : undefined)));
    }
  }

  private audit(): void {
    for (const build of store.all()) {
      if (hud.playersNear(build, Config.MARKS_RANGE * 2).length === 0) continue;
      build.syncWithWorld();
    }
  }

  private nearestBuild(player: Player): Build | undefined {
    return store.nearest(player.dimension.id, player.location, Builder.USE_RANGE_TO_BUILD, true);
  }

  // Both itemUse (air) and playerInteractWithBlock (block) can fire for one click: handle the first only
  private handleUse(player: Player, item: ItemStack): void {
    if (!item.typeId.startsWith("scoutcamp:")) return;
    const tick = system.currentTick;
    if (this.lastUseTick.get(player.id) === tick) return;
    this.lastUseTick.set(player.id, tick);

    if (item.typeId === Items.PLAN) {
      preview.tryStake(player);
      return;
    }

    const build = this.nearestBuild(player);
    if (!build) return this.refuse(player, Text.t(Keys.MSG_NO_BUILD_NEAR));

    const step = build.currentStep();
    if (step > build.layout.stepCount) return;
    if (build.layout.stepItem(step) !== item.typeId) return this.refuse(player, Text.t(Keys.MSG_WRONG_STEP, Text.t(Keys.STEP_NAME(build.layout.id, step))));
    const needsNails = build.pendingPieces(step).some((p) => p instanceof NailPiece);
    if (needsNails && Inventory.count(player, Items.NAIL) < Config.NAILS_PER_BOARD) return this.refuse(player, Text.t(Keys.MSG_NEED_NAILS));

    const candidates = build.pendingPieces(step).filter((p) => !(p instanceof NailPiece) || build.isPlaced(p.boardId));
    const piece = step === build.layout.stepCount ? candidates[0] : this.pickByAim(player, build, candidates);
    if (!piece) return this.refuse(player, Text.t(Keys.MSG_TOO_FAR));
    this.placeWithMaterials(build, piece, player);
  }

  private refuse(player: Player, why: RawMessage): void {
    Text.send(player, why);
    hud.denied(player);
  }

  // Places the piece and takes the materials from the player
  public placeWithMaterials(build: Build, piece: Piece, player: Player): void {
    if (!build.place(piece, player)) return;
    switch (piece.consumes) {
      case undefined:
        break;
      case Items.LONG_LOG:
        if (!carry.consumeCarriedLog(player)) Inventory.consumeHeld(player, Items.LONG_LOG);
        break;
      case Items.NAIL:
        Inventory.remove(player, Items.NAIL, Config.NAILS_PER_BOARD);
        Inventory.wearHammer(player);
        break;
      default:
        Inventory.consumeHeld(player, piece.consumes);
    }
  }

  // The pending piece closest to the player's line of sight (up to USE_RAY_MAX_DISTANCE, cut at the first block hit)
  public pickByAim(player: Player, build: Build, candidates: Piece[]): Piece | undefined {
    let head: Vector3;
    let dir: Vector3;
    try {
      head = player.getHeadLocation();
      dir = player.getViewDirection();
    } catch {
      return undefined;
    }
    let maxD: number = Config.USE_RAY_MAX_DISTANCE;
    try {
      const hit = player.getBlockFromViewDirection({ maxDistance: Config.USE_RAY_MAX_DISTANCE, includePassableBlocks: false, includeLiquidBlocks: false });
      if (hit) {
        const hp = { x: hit.block.x + hit.faceLocation.x, y: hit.block.y + hit.faceLocation.y, z: hit.block.z + hit.faceLocation.z };
        maxD = Math.min(maxD, Vec.distance(head, hp) + 0.75);
      }
    } catch {
      // no hit info
    }
    const samples: Vector3[] = [];
    for (let d = 0; d <= maxD; d += 0.25) samples.push({ x: head.x + dir.x * d, y: head.y + dir.y * d, z: head.z + dir.z * d });

    let best: Piece | undefined;
    let bestD: number = Config.PICK_MAX_DISTANCE;
    for (const piece of candidates) {
      const c = build.frame.point(piece.center);
      for (const s of samples) {
        const d = Vec.distance(c, s);
        if (d < bestD) {
          bestD = d;
          best = piece;
        }
      }
    }
    return best;
  }

  // Empty-hand click on the stake: repeat the step, what is missing and the recipe
  private showStatus(player: Player, stakeBlock: Block): void {
    const build = store.buildsAt(stakeBlock.dimension.id, stakeBlock.location)[0];
    if (!build) return;
    const p = build.progress();
    if (p.step > build.layout.stepCount) {
      Text.send(player, Text.t(Keys.BAR_DONE));
      return;
    }
    Text.send(player, Text.t(Keys.MSG_STATUS, String(p.step), Text.t(Keys.STEP_NAME(build.layout.id, p.step)), Text.counter(p.done, p.total)));
    const need = build.layout.stepItem(p.step);
    if (!need) return;
    Text.send(player, Text.t(Keys.MSG_STATUS_NEED, Text.itemName(need), Text.recipeOf(need)));
    if (need === Items.NAIL) Text.send(player, Text.t(Keys.MSG_STATUS_NEED, Text.itemName(Items.HAMMER), Text.recipeOf(Items.HAMMER)));
  }
}

export const builder = new Builder();
