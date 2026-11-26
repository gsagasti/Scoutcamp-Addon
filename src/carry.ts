// Carrying the long log (spec section 7). The log never exists as a loose item: on the ground it is the
// entity scoutcamp:ground_log, in the hands it is an item locked into the selected hotbar slot.
// Invariant: the other form is always created before the current one is removed.
import {
  ItemLockMode,
  ItemStack,
  system,
  world,
  type Container,
  type Dimension,
  type Player,
  type Vector3,
} from "@minecraft/server";
import { Config } from "./config.js";
import { Entities, Items, Props, Sounds } from "./ids.js";
import {
  defer,
  getValidEntity,
  getValidPlayer,
  guarded,
  isInt,
  safeGetBlock,
  safeGetInventory,
} from "./safe.js";
import { playSoundTo } from "./sound.js";
import { Keys, sendMessage, t } from "./text.js";

const SLOWNESS = "slowness";
// Renewed every cycle; long enough to bridge a skipped tick, short enough to vanish soon after dropping.
const SLOWNESS_TICKS = Config.CARRY_INTERVAL_TICKS * 3 + 10;
const HOTBAR_SIZE = 9;
// The entity is spawned this far above the feet so it settles onto the floor.
const SPAWN_LIFT = 0.5;

function isLongLog(item: ItemStack | undefined): item is ItemStack {
  return item !== undefined && item.typeId === Items.LONG_LOG;
}

function isCarriedForm(item: ItemStack | undefined): item is ItemStack {
  return isLongLog(item) && item.lockMode === ItemLockMode.slot;
}

function makeCarriedLog(): ItemStack {
  const item = new ItemStack(Items.LONG_LOG, 1);
  item.lockMode = ItemLockMode.slot;
  item.keepOnDeath = true;
  return item;
}

function isHotbarSlot(v: unknown): v is number {
  return isInt(v) && v >= 0 && v < HOTBAR_SIZE;
}

function safeGetItem(inv: Container, slot: number): ItemStack | undefined {
  try {
    return inv.getItem(slot);
  } catch {
    return undefined;
  }
}

function safeSetItem(inv: Container, slot: number, item: ItemStack | undefined): boolean {
  try {
    inv.setItem(slot, item);
    return true;
  } catch {
    return false;
  }
}

function safeSelectedSlot(player: Player): number | undefined {
  try {
    const s = player.selectedSlotIndex;
    return isHotbarSlot(s) ? s : undefined;
  } catch {
    return undefined;
  }
}

function safeYaw(player: Player): number | undefined {
  try {
    return player.getRotation().y;
  } catch {
    return undefined;
  }
}

export class Carry {
  // player id → hotbar slot holding the carried log (mirrored in Props.PLAYER_CARRY_SLOT)
  private readonly slots = new Map<string, number>();
  private started = false;

  start(): void {
    if (this.started) return;
    this.started = true;

    world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
      guarded("carry.interact", () => {
        if (ev.target.typeId !== Entities.GROUND_LOG) return;
        ev.cancel = true;
        const playerId = ev.player.id;
        const entityId = ev.target.id;
        defer("carry.pickUp", () => this.pickUp(playerId, entityId));
      });
    });

    world.afterEvents.entityDie.subscribe(
      (ev) => {
        guarded("carry.die", () => this.onDeath(ev.deadEntity.id));
      },
      { entityTypes: ["minecraft:player"] },
    );

    world.afterEvents.playerSpawn.subscribe((ev) => {
      if (!ev.initialSpawn) return;
      guarded("carry.spawn", () => this.revalidate(ev.player));
    });

    world.afterEvents.playerLeave.subscribe((ev) => {
      // The dynamic property keeps the slot; the player is revalidated on their next spawn.
      this.slots.delete(ev.playerId);
    });

    system.runInterval(() => guarded("carry.tick", () => this.tick()), Config.CARRY_INTERVAL_TICKS);

    // After /reload the map is empty but the properties survive: pick them up for players already online.
    guarded("carry.start", () => {
      for (const p of world.getAllPlayers()) this.revalidate(p);
    });
  }

  // True only when the selected slot really holds the locked log (the map alone is not trusted).
  isCarrying(player: Player): boolean {
    const slot = this.carrySlotOf(player);
    if (slot === undefined) return false;
    if (safeSelectedSlot(player) !== slot) return false;
    const inv = safeGetInventory(player);
    return inv !== undefined && isCarriedForm(safeGetItem(inv, slot));
  }

  // Removes the carried log from the hand once it has been placed in the build.
  consumeCarriedLog(player: Player): boolean {
    if (!this.isCarrying(player)) return false;
    const slot = this.carrySlotOf(player);
    const inv = safeGetInventory(player);
    if (slot === undefined || !inv) return false;
    if (!safeSetItem(inv, slot, undefined)) return false;
    this.clearCarry(player);
    return true;
  }

  // Puts a locked log into the selected slot when it is empty and the player carries nothing.
  giveCarriedLog(player: Player): boolean {
    const inv = safeGetInventory(player);
    const selected = safeSelectedSlot(player);
    if (!inv || selected === undefined) return false;
    if (this.liveCarrySlot(player, inv) !== undefined) return false;
    if (safeGetItem(inv, selected) !== undefined) return false;
    return this.placeCarriedLog(player, inv, selected);
  }

  // Spawns a ground log lying at `location` (feet position). False when the position cannot be read or
  // the spawn fails; the caller must then keep the item form.
  spawnGroundLog(dimension: Dimension, location: Vector3, yaw?: number): boolean {
    if (!safeGetBlock(dimension, location)) return false;
    try {
      const entity = dimension.spawnEntity(Entities.GROUND_LOG, {
        x: location.x,
        y: location.y + SPAWN_LIFT,
        z: location.z,
      });
      if (!entity.isValid) return false;
      if (yaw !== undefined) {
        try {
          entity.setRotation({ x: 0, y: yaw });
        } catch {
          // rotation is cosmetic
        }
      }
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] spawnGroundLog: ${String(e)}`);
      return false;
    }
  }

  // ---- state -------------------------------------------------------------------------------------

  private carrySlotOf(player: Player): number | undefined {
    const inMap = this.slots.get(player.id);
    if (inMap !== undefined) return inMap;
    const persisted = this.persistedSlot(player);
    if (persisted !== undefined) this.slots.set(player.id, persisted);
    return persisted;
  }

  // The carry slot, but only while it still holds a long log; a stale record is forgotten on the spot.
  private liveCarrySlot(player: Player, inv: Container): number | undefined {
    const slot = this.carrySlotOf(player);
    if (slot === undefined) return undefined;
    if (isLongLog(safeGetItem(inv, slot))) return slot;
    this.clearCarry(player);
    return undefined;
  }

  private persistedSlot(player: Player): number | undefined {
    try {
      const v = player.getDynamicProperty(Props.PLAYER_CARRY_SLOT);
      return isHotbarSlot(v) ? v : undefined;
    } catch {
      return undefined;
    }
  }

  private setCarry(player: Player, slot: number): void {
    this.slots.set(player.id, slot);
    try {
      player.setDynamicProperty(Props.PLAYER_CARRY_SLOT, slot);
    } catch (e) {
      console.warn(`[scoutcamp] carry slot property: ${String(e)}`);
    }
    this.applyWeight(player);
  }

  private clearCarry(player: Player): void {
    this.slots.delete(player.id);
    try {
      player.setDynamicProperty(Props.PLAYER_CARRY_SLOT, undefined);
    } catch {
      // player gone
    }
    try {
      player.removeEffect(SLOWNESS);
    } catch {
      // player gone
    }
  }

  private applyWeight(player: Player): void {
    try {
      player.addEffect(SLOWNESS, SLOWNESS_TICKS, {
        amplifier: Config.CARRY_SLOWNESS_AMPLIFIER,
        showParticles: false,
      });
    } catch {
      // player gone
    }
  }

  // Writes a fresh locked log into `slot` and records the carry. Verifies the write before trusting it.
  private placeCarriedLog(player: Player, inv: Container, slot: number): boolean {
    if (!safeSetItem(inv, slot, makeCarriedLog())) return false;
    if (!isCarriedForm(safeGetItem(inv, slot))) return false;
    this.setCarry(player, slot);
    return true;
  }

  // Spawns a ground log at the player's feet, facing the player's yaw.
  private dropAtFeet(player: Player): boolean {
    try {
      return this.spawnGroundLog(player.dimension, player.location, safeYaw(player));
    } catch {
      return false;
    }
  }

  // ---- pick up -----------------------------------------------------------------------------------

  private pickUp(playerId: string, entityId: string): void {
    const entity = getValidEntity(entityId);
    if (!entity || entity.typeId !== Entities.GROUND_LOG) return; // someone else took it first
    const player = getValidPlayer(playerId);
    if (!player) return;
    const inv = safeGetInventory(player);
    const selected = safeSelectedSlot(player);
    if (!inv || selected === undefined) return;

    if (this.liveCarrySlot(player, inv) !== undefined) {
      sendMessage(player, t(Keys.MSG_ALREADY_CARRYING));
      playSoundTo(player, Sounds.DENIED);
      return;
    }
    if (safeGetItem(inv, selected) !== undefined) {
      sendMessage(player, t(Keys.MSG_HAND_BUSY));
      playSoundTo(player, Sounds.DENIED);
      return;
    }

    // Item first, entity second: never remove the log without its other form existing.
    if (!this.placeCarriedLog(player, inv, selected)) return;
    try {
      entity.remove();
    } catch (e) {
      // The item exists; undo it so the log is not duplicated.
      console.warn(`[scoutcamp] ground log remove: ${String(e)}`);
      safeSetItem(inv, selected, undefined);
      this.clearCarry(player);
      return;
    }
    playSoundTo(player, Sounds.LOG_HANDLE);
    sendMessage(player, t(Keys.MSG_LOG_TAKEN));
  }

  // ---- death / reconnect -------------------------------------------------------------------------

  private onDeath(playerId: string): void {
    const player = getValidPlayer(playerId);
    if (!player) return;
    const slot = this.carrySlotOf(player);
    if (slot === undefined) return;
    const inv = safeGetInventory(player);
    if (!inv) return;
    const item = safeGetItem(inv, slot);
    if (!isLongLog(item)) {
      this.clearCarry(player);
      return;
    }
    // Spawn at the death location; the item has keepOnDeath so it is still in the slot.
    let spawned = false;
    try {
      spawned = this.spawnGroundLog(player.dimension, player.location, safeYaw(player));
    } catch {
      spawned = false;
    }
    if (!spawned) return; // keep the item; the interval drops it after respawn
    safeSetItem(inv, slot, undefined);
    this.clearCarry(player);
  }

  // Re-checks a persisted carry (reconnect, /reload): keep it, drop it to the ground, or forget it.
  private revalidate(player: Player): void {
    if (!player.isValid) return;
    const slot = this.carrySlotOf(player);
    if (slot === undefined) return;
    const inv = safeGetInventory(player);
    if (!inv) return; // inventory not ready: the interval retries
    const item = safeGetItem(inv, slot);
    if (!isLongLog(item)) {
      this.clearCarry(player);
      return;
    }
    if (safeSelectedSlot(player) === slot) {
      this.normalizeCarried(player, inv, slot, item);
      this.applyWeight(player);
      return;
    }
    // Not selected any more: it goes to the ground. On failure the state stays and the interval retries.
    this.dropCarried(player, inv, slot);
  }

  // ---- interval ----------------------------------------------------------------------------------

  private tick(): void {
    let players: Player[];
    try {
      players = world.getAllPlayers();
    } catch {
      return;
    }
    for (const player of players) {
      guarded("carry.player", () => {
        if (!player.isValid) return;
        const inv = safeGetInventory(player);
        if (!inv) return;
        this.tickCarried(player, inv);
        this.tickStrays(player, inv);
      });
    }
  }

  // Drops the carried log when the hotbar selection changed; otherwise keeps it normalized and heavy.
  private tickCarried(player: Player, inv: Container): void {
    const slot = this.carrySlotOf(player);
    if (slot === undefined) return;
    const item = safeGetItem(inv, slot);
    if (!isLongLog(item)) {
      this.clearCarry(player); // consumed or lost outside our control
      return;
    }
    const selected = safeSelectedSlot(player);
    if (selected === undefined) return;
    if (selected !== slot) {
      this.dropCarried(player, inv, slot);
      return;
    }
    this.normalizeCarried(player, inv, slot, item);
    this.applyWeight(player);
  }

  // Long logs outside the carried slot, or not locked, come from crafting or commands: the first one is
  // taken in hand if possible, every other one goes to the ground.
  private tickStrays(player: Player, inv: Container): void {
    let size: number;
    try {
      size = inv.size;
    } catch {
      return;
    }
    for (let i = 0; i < size; i++) {
      const item = safeGetItem(inv, i);
      if (!isLongLog(item)) continue;
      const carrySlot = this.carrySlotOf(player);
      if (i === carrySlot && isCarriedForm(item)) continue;

      if (carrySlot === undefined) {
        const selected = safeSelectedSlot(player);
        if (selected === i) {
          // Already in hand, just not locked: lock it in place (surplus units are handled there).
          this.setCarry(player, i);
          this.normalizeCarried(player, inv, i, item);
          playSoundTo(player, Sounds.LOG_HANDLE);
          sendMessage(player, t(Keys.MSG_LOG_TAKEN));
          continue;
        }
        if (selected !== undefined && safeGetItem(inv, selected) === undefined) {
          // Adopt it: create the carried form in the hand first, then take one unit off the stray stack.
          if (!this.placeCarriedLog(player, inv, selected)) continue;
          playSoundTo(player, Sounds.LOG_HANDLE);
          sendMessage(player, t(Keys.MSG_LOG_TAKEN));
          if (item.amount <= 1) {
            safeSetItem(inv, i, undefined);
            continue;
          }
          const rest = item.clone();
          rest.amount = item.amount - 1;
          if (!safeSetItem(inv, i, rest)) continue;
          this.spillStack(player, inv, i, rest);
          continue;
        }
      }
      this.spillStack(player, inv, i, item);
    }
  }

  // Puts every unit of a stray stack on the ground; whatever cannot be spawned stays in the slot.
  private spillStack(player: Player, inv: Container, slot: number, item: ItemStack): void {
    let remaining = Math.max(1, item.amount);
    while (remaining > 0 && this.dropAtFeet(player)) remaining--;
    if (remaining === item.amount) return; // nothing spawned: keep the item, retry next cycle
    if (remaining === 0) {
      safeSetItem(inv, slot, undefined);
    } else {
      const rest = item.clone();
      rest.amount = remaining;
      safeSetItem(inv, slot, rest);
    }
    playSoundTo(player, Sounds.LOG_HANDLE);
    sendMessage(player, t(Keys.MSG_LOG_DROPPED));
  }

  // Ground form first, then the slot is cleared.
  private dropCarried(player: Player, inv: Container, slot: number): void {
    if (!this.dropAtFeet(player)) return; // position not readable: keep the item, retry next cycle
    safeSetItem(inv, slot, undefined);
    this.clearCarry(player);
    playSoundTo(player, Sounds.LOG_HANDLE);
    sendMessage(player, t(Keys.MSG_LOG_DROPPED));
  }

  // A carried stack is exactly one locked, death-proof log.
  private normalizeCarried(player: Player, inv: Container, slot: number, item: ItemStack): void {
    if (!this.slots.has(player.id)) this.setCarry(player, slot);
    // Surplus units (only possible via commands, max stack is 1) go to the ground one by one; a unit is
    // only trimmed from the stack after its ground form exists.
    let amount = item.amount;
    while (amount > 1 && this.dropAtFeet(player)) amount--;
    if (amount === item.amount && item.lockMode === ItemLockMode.slot && item.keepOnDeath) return;
    const fixed = item.clone();
    fixed.amount = amount;
    fixed.lockMode = ItemLockMode.slot;
    fixed.keepOnDeath = true;
    safeSetItem(inv, slot, fixed);
  }
}

export const carry = new Carry();
