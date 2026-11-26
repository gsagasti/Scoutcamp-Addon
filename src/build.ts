// Current step, counters, piece selection by aim, placement, consumption of materials, and the world audit.
import { system, world, type Block, type Container, type ItemStack, type Player, type Vector3 } from "@minecraft/server";
import { carry } from "./carry.js";
import { Config } from "./config.js";
import { Blocks, Items, Sounds } from "./ids.js";
import { PIECES, STEP_COUNT, STEP_ITEM, boardOfNail, type Piece, type PieceKind } from "./layout.js";
import { announceChange, denied, markCompleted, playersNear } from "./hud.js";
import { canPlace, dropReturns, erasePiece, isIntact, piecesRemovedWith, placeLadderBlock, spawnItemAt, writePiece } from "./pieces.js";
import { playSoundAt, playSoundTo } from "./sound.js";
import { defer, distance, guarded, safeGetInventory, safeGetMainhand, safeSetMainhand } from "./safe.js";
import { store, type Build, type StepProgress } from "./store.js";
import { Keys, counter, itemName, recipeOf, sendMessage, t } from "./text.js";
import { placeTent, tentIsIntact } from "./tent.js";
import { preview } from "./preview.js";

const USE_RANGE_TO_BUILD = 14; // a build counts as "near" when the player is within this distance of its center

function kindSound(kind: PieceKind) {
  switch (kind) {
    case "lash":
      return Sounds.LASH;
    case "board":
      return Sounds.PLACE_BOARD;
    case "nail":
      return Sounds.NAIL;
    default:
      return Sounds.PLACE_WOOD;
  }
}

// ---- inventory helpers ----

export function countItems(container: Container, itemId: string): number {
  let n = 0;
  for (let i = 0; i < container.size; i++) {
    try {
      const it = container.getItem(i);
      if (it && it.typeId === itemId) n += it.amount;
    } catch {
      // skip
    }
  }
  return n;
}

export function removeItems(container: Container, itemId: string, amount: number): boolean {
  if (countItems(container, itemId) < amount) return false;
  let left = amount;
  for (let i = 0; i < container.size && left > 0; i++) {
    try {
      const it = container.getItem(i);
      if (!it || it.typeId !== itemId) continue;
      const take = Math.min(left, it.amount);
      left -= take;
      if (it.amount - take <= 0) container.setItem(i, undefined);
      else {
        it.amount -= take;
        container.setItem(i, it);
      }
    } catch {
      // skip
    }
  }
  return left === 0;
}

export class Pieces {
  // Writes the piece into the world and records it. Tells the actor when the spot is blocked.
  place(build: Build, piece: Piece, actor?: Player): boolean {
    const result = canPlace(build, piece);
    if (result !== "ok") {
      if (actor) {
        sendMessage(actor, t(result === "blocked" ? Keys.MSG_BLOCKED : Keys.MSG_CANNOT_PLACE_HERE));
        denied(actor);
      }
      return false;
    }
    if (!writePiece(build, piece)) {
      if (actor) denied(actor);
      return false;
    }
    build.setPlaced(piece.id, true);
    store.save(build);
    return true;
  }

  // Removes a placed piece (and its nail if it is a board), returns the material, re-evaluates the step.
  remove(build: Build, piece: Piece, actor?: Player): void {
    const before = build.progress();
    if (piece.kind === "stake") {
      erasePiece(build, piece);
      dropReturns(build, { ...piece, returns: Items.PLAN });
      store.remove(build.id);
      if (actor) sendMessage(actor, t(Keys.MSG_PLAN_RETURNED));
      const dim = build.dimension();
      if (dim) playSoundAt(dim, build.frame.point(piece.center), Sounds.PLACE_WOOD);
      return;
    }
    for (const p of piecesRemovedWith(piece, build)) {
      erasePiece(build, p);
      build.setPlaced(p.id, false);
      if (p.kind !== "nail") dropReturns(build, p);
    }
    store.save(build);
    const dim = build.dimension();
    if (dim) playSoundAt(dim, build.frame.point(piece.center), Sounds.PLACE_WOOD);
    if (actor) sendMessage(actor, t(Keys.MSG_PIECE_REMOVED, t(Keys.PIECE(piece.kind))));
    this.afterChange(build, before, actor);
  }

  // Decrements the held stack by one if it is the expected item
  consumeHeldItem(player: Player, itemId: string): boolean {
    const held = safeGetMainhand(player);
    if (!held || held.typeId !== itemId) return false;
    if (held.amount > 1) {
      held.amount -= 1;
      return safeSetMainhand(player, held);
    }
    return safeSetMainhand(player, undefined);
  }

  // Shared epilogue after any change: persist, announce step changes, keep the complete flag honest
  afterChange(build: Build, before: StepProgress, actor?: Player): void {
    const after = build.progress();
    const complete = after.step > STEP_COUNT;
    if (build.data.complete !== complete) {
      build.data.complete = complete;
      if (complete) markCompleted(build);
    }
    store.save(build);
    announceChange(build, before, actor);
  }

  // Compares the saved state with the world (spec section 12). Holes and ladders are counted from the world,
  // other missing pieces are given up as lost. Unreadable cells leave the build untouched.
  syncWithWorld(build: Build, actor?: Player): boolean {
    const before = build.progress();
    let changed = false;
    for (const piece of PIECES) {
      if (piece.kind === "tent") {
        if (build.isPlaced(piece.id) && !tentIsIntact(build)) {
          build.setPlaced(piece.id, false);
          build.data.tentEntity = undefined;
          changed = true;
        }
        continue;
      }
      if (piece.kind === "stake" && build.data.complete) continue; // removed from the ground while the tent stands
      const intact = isIntact(build, piece);
      if (intact === undefined) continue;
      if (piece.kind === "hole" || piece.kind === "ladder") {
        if (build.setPlaced(piece.id, intact)) changed = true;
      } else if (!intact && build.isPlaced(piece.id)) {
        build.setPlaced(piece.id, false);
        changed = true;
      }
    }
    if (changed) {
      const after = build.progress();
      if (actor && after.done > before.done && after.step === before.step) {
        const piece = PIECES.find((p) => p.step === after.step);
        if (piece) playSoundTo(actor, kindSound(piece.kind));
      }
      this.afterChange(build, before, actor);
    }
    return changed;
  }
}

export const pieces = new Pieces();

// ---- item use ----

export class Builder {
  private readonly lastUseTick = new Map<string, number>();

  start(): void {
    world.afterEvents.itemUse.subscribe((ev) => {
      guarded("build.itemUse", () => {
        const player = ev.source;
        if (!player.isValid) return;
        this.handleUse(player, ev.itemStack, undefined);
      });
    });

    world.afterEvents.playerInteractWithBlock.subscribe((ev) => {
      guarded("build.interactBlock", () => {
        const player = ev.player;
        if (!player.isValid) return;
        const item = ev.beforeItemStack;
        if (!item) {
          if (ev.block.typeId === Blocks.STAKE) this.showStatus(player, ev.block);
          return;
        }
        this.handleUse(player, item, ev.block);
      });
    });

    if (Config.LADDER_PLAN_B) {
      world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
        guarded("build.ladderPlanB", () => {
          const item = ev.itemStack;
          if (!item || item.typeId !== Items.LADDER) return;
          const player = ev.player;
          const build = this.nearestBuild(player);
          if (!build || build.currentStep() !== 7) return;
          const piece = this.pickByAim(player, build, build.pendingPieces(7));
          if (!piece) return;
          ev.cancel = true;
          const id = player.id;
          defer("build.ladderPlanB.place", () => {
            const p = world.getAllPlayers().find((x) => x.id === id && x.isValid);
            if (!p) return;
            this.placeWithFeedback(build, piece, p);
          });
        });
      });
    }

    // Holes dug and ladders placed/removed by vanilla means: re-count the affected build at once
    world.afterEvents.playerBreakBlock.subscribe((ev) => {
      guarded("build.afterBreak", () => this.syncAt(ev.block, ev.player));
    });
    world.afterEvents.playerPlaceBlock.subscribe((ev) => {
      guarded("build.afterPlace", () => this.syncAt(ev.block, ev.player));
    });

    system.runInterval(() => guarded("build.audit", () => this.audit()), Config.AUDIT_INTERVAL_TICKS);
  }

  private syncAt(block: Block, player: Player): void {
    for (const build of store.buildsAt(block.dimension.id, block.location)) {
      system.run(() => guarded("build.sync", () => void pieces.syncWithWorld(build, player.isValid ? player : undefined)));
    }
  }

  private audit(): void {
    for (const build of store.all()) {
      if (playersNear(build, Config.MARKS_RANGE * 2).length === 0) continue;
      pieces.syncWithWorld(build);
    }
  }

  private nearestBuild(player: Player): Build | undefined {
    return store.nearest(player.dimension.id, player.location, USE_RANGE_TO_BUILD, true);
  }

  // Both itemUse (air) and playerInteractWithBlock (block) can fire for one click: handle the first only
  private handleUse(player: Player, item: ItemStack, block: Block | undefined): void {
    void block;
    const isAddonItem = item.typeId.startsWith("scoutcamp:");
    if (!isAddonItem) return;
    const tick = system.currentTick;
    if (this.lastUseTick.get(player.id) === tick) return;
    this.lastUseTick.set(player.id, tick);

    if (item.typeId === Items.PLAN) {
      preview.tryStake(player);
      return;
    }

    const build = this.nearestBuild(player);
    if (!build) {
      sendMessage(player, t(Keys.MSG_NO_BUILD_NEAR));
      denied(player);
      return;
    }
    const progress = build.progress();
    const step = progress.step;
    if (step > STEP_COUNT) return;
    const expected = STEP_ITEM[step];
    if (expected !== item.typeId) {
      sendMessage(player, t(Keys.MSG_WRONG_STEP, t(Keys.STEP_NAME(step))));
      denied(player);
      return;
    }

    if (step === 9) {
      const inv = safeGetInventory(player);
      if (!inv || countItems(inv, Items.NAIL) < Config.NAILS_PER_BOARD) {
        sendMessage(player, t(Keys.MSG_NEED_NAILS));
        denied(player);
        return;
      }
    }

    const candidates = build.pendingPieces(step).filter((p) => p.kind !== "nail" || this.nailBoardPlaced(build, p));
    const piece = step === 10 ? candidates[0] : this.pickByAim(player, build, candidates);
    if (!piece) {
      sendMessage(player, t(Keys.MSG_TOO_FAR));
      denied(player);
      return;
    }
    this.placeWithFeedback(build, piece, player);
  }

  private nailBoardPlaced(build: Build, nail: Piece): boolean {
    const board = boardOfNail(nail);
    return board !== undefined && build.isPlaced(board.id);
  }

  // Places the piece, consumes materials, plays the sound and announces progress
  placeWithFeedback(build: Build, piece: Piece, player: Player): void {
    const before = build.progress();
    if (piece.kind === "tent") {
      if (!placeTent(build, player)) return;
      pieces.consumeHeldItem(player, Items.ROLLED_TENT);
      pieces.afterChange(build, before, player);
      return;
    }
    if (!pieces.place(build, piece, player)) return;
    this.consumeFor(piece, player);
    const dim = build.dimension();
    if (dim) playSoundAt(dim, build.frame.point(piece.center), kindSound(piece.kind));
    pieces.afterChange(build, before, player);
  }

  private consumeFor(piece: Piece, player: Player): void {
    switch (piece.consumes) {
      case Items.LONG_LOG:
        if (!carry.consumeCarriedLog(player)) pieces.consumeHeldItem(player, Items.LONG_LOG);
        break;
      case Items.NAIL: {
        const inv = safeGetInventory(player);
        if (inv) removeItems(inv, Items.NAIL, Config.NAILS_PER_BOARD);
        this.wearHammer(player);
        break;
      }
      case undefined:
        break;
      default:
        pieces.consumeHeldItem(player, piece.consumes);
    }
  }

  private wearHammer(player: Player): void {
    const held = safeGetMainhand(player);
    if (!held || held.typeId !== Items.HAMMER) return;
    try {
      const dur = held.getComponent("minecraft:durability");
      if (!dur) return;
      if (dur.damage + 1 >= dur.maxDurability) {
        safeSetMainhand(player, undefined);
        playSoundTo(player, Sounds.TOOL_BREAK);
      } else {
        dur.damage += 1;
        safeSetMainhand(player, held);
      }
    } catch {
      // keep the hammer
    }
  }

  // The pending piece closest to the player's line of sight (up to USE_RAY_MAX_DISTANCE, cut at the first block hit)
  pickByAim(player: Player, build: Build, candidates: Piece[]): Piece | undefined {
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
        maxD = Math.min(maxD, distance(head, hp) + 0.75);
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
        const d = distance(c, s);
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
    if (p.step > STEP_COUNT) {
      sendMessage(player, t(Keys.BAR_DONE));
      return;
    }
    sendMessage(player, t(Keys.MSG_STATUS, String(p.step), t(Keys.STEP_NAME(p.step)), counter(p.done, p.total)));
    const need = STEP_ITEM[p.step];
    if (need) {
      sendMessage(player, t(Keys.MSG_STATUS_NEED, itemName(need), recipeOf(need)));
      if (p.step === 9) sendMessage(player, t(Keys.MSG_STATUS_NEED, itemName(Items.NAIL), recipeOf(Items.NAIL)));
    }
  }
}

export const builder = new Builder();

// Used by the debug commands: force every pending piece of the current step into the world
export function forceCompleteStep(build: Build, operator?: Player): number {
  const before = build.progress();
  if (before.step > STEP_COUNT) return 0;
  let n = 0;
  for (const piece of build.pendingPieces(before.step)) {
    if (piece.kind === "tent") {
      if (placeTent(build, operator)) n++;
      continue;
    }
    if (piece.kind === "hole") {
      // the ground block is replaced by air no matter what it is
      if (writePiece(build, piece)) {
        build.setPlaced(piece.id, true);
        n++;
      }
      continue;
    }
    if (piece.kind === "ladder") {
      const dim = build.dimension();
      const cell = piece.cells[0];
      if (!dim || !cell) continue;
      const block = dim.getBlock(build.frame.cell(cell));
      if (block && placeLadderBlock(block, build.data.facing)) {
        build.setPlaced(piece.id, true);
        n++;
      }
      continue;
    }
    if (canPlace(build, piece) === "ok" && writePiece(build, piece)) {
      build.setPlaced(piece.id, true);
      n++;
    }
  }
  pieces.afterChange(build, before, operator);
  return n;
}

export { spawnItemAt };
