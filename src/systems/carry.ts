// Carrying the long log. It never exists as a loose item: on the ground it is the entity scoutcamp:ground_log,
// in the hands it is an item locked into the selected hotbar slot.
// Invariant: the other form is always created before the current one is removed.
import { ItemLockMode, ItemStack, system, world, type Container, type Dimension, type Player, type Vector3 } from "@minecraft/server";
import { Safe } from "../helpers/safe.js";
import { Sound } from "../helpers/sound.js";
import { Keys, Text } from "../helpers/text.js";
import { Entities, Items, Props, Sounds } from "../ids.js";

export class Carry {
  private static readonly TICK = 4; // how often the carried slot is checked; stray logs are scanned every 5th time
  private readonly slots = new Map<string, number>(); // player id → hotbar slot holding the carried log (mirrored in Props.PLAYER_CARRY_SLOT)
  private started = false;
  private ticks = 0;

  public start(): void {
    if (this.started) return;
    this.started = true;
    world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
      Safe.guarded("carry.interact", () => {
        if (ev.target.typeId !== Entities.GROUND_LOG) return;
        ev.cancel = true;
        const playerId = ev.player.id;
        const entityId = ev.target.id;
        Safe.defer("carry.pickUp", () => this.pickUp(playerId, entityId));
      });
    });
    world.afterEvents.entityDie.subscribe((ev) => Safe.guarded("carry.die", () => this.onDeath(ev.deadEntity.id)), { entityTypes: ["minecraft:player"] });
    world.afterEvents.playerSpawn.subscribe((ev) => ev.initialSpawn && Safe.guarded("carry.spawn", () => this.revalidate(ev.player)));
    world.afterEvents.playerLeave.subscribe((ev) => this.slots.delete(ev.playerId)); // the property keeps the slot; revalidated on the next spawn
    system.runInterval(() => {
      const scanStrays = ++this.ticks % 5 === 0;
      Safe.guarded("carry.tick", () => world.getAllPlayers().forEach((p) => Safe.guarded("carry.player", () => this.tickPlayer(p, scanStrays))));
    }, Carry.TICK);
    Safe.guarded("carry.start", () => world.getAllPlayers().forEach((p) => this.revalidate(p))); // after /reload the map is empty but the properties survive
  }

  // True only when the selected slot really holds the locked log (the map alone is not trusted)
  public isCarrying(player: Player): boolean {
    const slot = this.carrySlotOf(player);
    const inv = Safe.inventory(player);
    return slot !== undefined && inv !== undefined && Carry.selectedSlot(player) === slot && Carry.isCarriedForm(Carry.item(inv, slot));
  }

  // Removes the carried log from the hand once it has been placed in the build
  public consumeCarriedLog(player: Player): boolean {
    const slot = this.carrySlotOf(player);
    const inv = Safe.inventory(player);
    if (!this.isCarrying(player) || slot === undefined || !inv || !Carry.setItem(inv, slot, undefined)) return false;
    this.clearCarry(player);
    return true;
  }

  // Puts a locked log into the selected slot when it is empty and the player carries nothing
  public giveCarriedLog(player: Player): boolean {
    const inv = Safe.inventory(player);
    const selected = Carry.selectedSlot(player);
    if (!inv || selected === undefined || this.liveCarrySlot(player, inv) !== undefined || Carry.item(inv, selected) !== undefined) return false;
    return this.placeCarriedLog(player, inv, selected);
  }

  // Spawns a ground log lying at `location` (feet position), or at the nearest free spot around it so logs never
  // pile up on one another. False when the position cannot be read or the spawn fails; the caller must then
  // keep the item form.
  public spawnGroundLog(dimension: Dimension, location: Vector3, yaw?: number): boolean {
    const at = this.freeSpotNear(dimension, location);
    if (!at) return false;
    try {
      const entity = dimension.spawnEntity(Entities.GROUND_LOG, { x: at.x, y: at.y + 0.5, z: at.z }); // dropped from slightly above so it settles
      if (!entity.isValid) return false;
      if (yaw !== undefined) entity.setRotation({ x: 0, y: yaw });
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] spawnGroundLog: ${String(e)}`);
      return false;
    }
  }

  // The spot itself, then a ring of 8 at 1.5 blocks, then one at 3: the first with no other ground log within 1.2
  private freeSpotNear(dimension: Dimension, location: Vector3): Vector3 | undefined {
    const candidates = [location];
    for (const r of [1.5, 3])
      for (let i = 0; i < 8; i++) candidates.push({ x: location.x + Math.cos((i * Math.PI) / 4) * r, y: location.y, z: location.z + Math.sin((i * Math.PI) / 4) * r });
    for (const c of candidates) {
      if (!Safe.block(dimension, c)) continue;
      try {
        if (dimension.getEntities({ type: Entities.GROUND_LOG, location: c, maxDistance: 1.2 }).length === 0) return c;
      } catch {
        return c;
      }
    }
    return undefined;
  }

  // ---- helpers around the API ----

  private static isLongLog(item: ItemStack | undefined): item is ItemStack {
    return item !== undefined && item.typeId === Items.LONG_LOG;
  }

  private static isCarriedForm(item: ItemStack | undefined): item is ItemStack {
    return Carry.isLongLog(item) && item.lockMode === ItemLockMode.slot;
  }

  private static makeCarriedLog(): ItemStack {
    const item = new ItemStack(Items.LONG_LOG, 1);
    item.lockMode = ItemLockMode.slot;
    item.keepOnDeath = true;
    return item;
  }

  private static item(inv: Container, slot: number): ItemStack | undefined {
    try {
      return inv.getItem(slot);
    } catch {
      return undefined;
    }
  }

  private static setItem(inv: Container, slot: number, item: ItemStack | undefined): boolean {
    try {
      inv.setItem(slot, item);
      return true;
    } catch {
      return false;
    }
  }

  private static selectedSlot(player: Player): number | undefined {
    try {
      return Safe.isInt(player.selectedSlotIndex) && player.selectedSlotIndex >= 0 && player.selectedSlotIndex < 9 ? player.selectedSlotIndex : undefined;
    } catch {
      return undefined;
    }
  }

  private static yaw(player: Player): number | undefined {
    try {
      return player.getRotation().y;
    } catch {
      return undefined;
    }
  }

  // ---- state ----

  private carrySlotOf(player: Player): number | undefined {
    const inMap = this.slots.get(player.id);
    if (inMap !== undefined) return inMap;
    try {
      const v = player.getDynamicProperty(Props.PLAYER_CARRY_SLOT);
      if (Safe.isInt(v) && v >= 0 && v < 9) this.slots.set(player.id, v);
      return this.slots.get(player.id);
    } catch {
      return undefined;
    }
  }

  // The carry slot, but only while it still holds a long log; a stale record is forgotten on the spot
  private liveCarrySlot(player: Player, inv: Container): number | undefined {
    const slot = this.carrySlotOf(player);
    if (slot !== undefined && Carry.isLongLog(Carry.item(inv, slot))) return slot;
    if (slot !== undefined) this.clearCarry(player);
    return undefined;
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
      player.removeEffect("slowness");
    } catch {
      // player gone
    }
  }

  private applyWeight(player: Player): void {
    try {
      player.addEffect("slowness", Carry.TICK * 3 + 10, { amplifier: 0, showParticles: false }); // renewed every tick, fades soon after dropping
    } catch {
      // player gone
    }
  }

  // Writes a fresh locked log into `slot` and records the carry. Verifies the write before trusting it.
  private placeCarriedLog(player: Player, inv: Container, slot: number): boolean {
    if (!Carry.setItem(inv, slot, Carry.makeCarriedLog()) || !Carry.isCarriedForm(Carry.item(inv, slot))) return false;
    this.setCarry(player, slot);
    return true;
  }

  private dropAtFeet(player: Player): boolean {
    try {
      return this.spawnGroundLog(player.dimension, player.location, Carry.yaw(player));
    } catch {
      return false;
    }
  }

  // ---- pick up / death / reconnect ----

  private pickUp(playerId: string, entityId: string): void {
    const entity = Safe.entity(entityId);
    const player = Safe.player(playerId);
    if (!entity || entity.typeId !== Entities.GROUND_LOG || !player) return; // someone else took it first
    const inv = Safe.inventory(player);
    const selected = Carry.selectedSlot(player);
    if (!inv || selected === undefined) return;
    if (this.liveCarrySlot(player, inv) !== undefined || Carry.item(inv, selected) !== undefined) {
      Text.send(player, Text.t(this.liveCarrySlot(player, inv) !== undefined ? Keys.MSG_ALREADY_CARRYING : Keys.MSG_HAND_BUSY));
      return Sound.to(player, Sounds.DENIED);
    }
    if (!this.placeCarriedLog(player, inv, selected)) return; // item first, entity second: never remove the log without its other form existing
    try {
      entity.remove();
    } catch (e) {
      console.warn(`[scoutcamp] ground log remove: ${String(e)}`);
      Carry.setItem(inv, selected, undefined); // undo, so the log is not duplicated
      return this.clearCarry(player);
    }
    Sound.to(player, Sounds.LOG_HANDLE);
    Text.send(player, Text.t(Keys.MSG_LOG_TAKEN));
  }

  // The item has keepOnDeath, so it is still in the slot: spawn the ground form at the death spot, then clear
  private onDeath(playerId: string): void {
    const player = Safe.player(playerId);
    const slot = player && this.carrySlotOf(player);
    const inv = player && Safe.inventory(player);
    if (!player || slot === undefined || !inv) return;
    if (!Carry.isLongLog(Carry.item(inv, slot))) return this.clearCarry(player);
    if (!this.dropAtFeet(player)) return; // keep the item; the interval drops it after respawn
    Carry.setItem(inv, slot, undefined);
    this.clearCarry(player);
  }

  // Re-checks a persisted carry (reconnect, /reload): keep it, drop it to the ground, or forget it
  private revalidate(player: Player): void {
    const slot = player.isValid ? this.carrySlotOf(player) : undefined;
    const inv = slot !== undefined ? Safe.inventory(player) : undefined;
    if (slot === undefined || !inv) return; // nothing recorded, or inventory not ready: the interval retries
    const item = Carry.item(inv, slot);
    if (!Carry.isLongLog(item)) return this.clearCarry(player);
    if (Carry.selectedSlot(player) !== slot) return this.dropCarried(player, inv, slot);
    this.normalizeCarried(player, inv, slot, item);
    this.applyWeight(player);
  }

  // ---- interval ----

  private tickPlayer(player: Player, scanStrays: boolean): void {
    const inv = player.isValid ? Safe.inventory(player) : undefined;
    if (!inv) return;
    this.tickCarried(player, inv);
    if (scanStrays) this.tickStrays(player, inv);
  }

  // Drops the carried log when the hotbar selection changed; otherwise keeps it normalized and heavy
  private tickCarried(player: Player, inv: Container): void {
    const slot = this.carrySlotOf(player);
    if (slot === undefined) return;
    const item = Carry.item(inv, slot);
    if (!Carry.isLongLog(item)) return this.clearCarry(player); // consumed or lost outside our control
    const selected = Carry.selectedSlot(player);
    if (selected === undefined) return;
    if (selected !== slot) return this.dropCarried(player, inv, slot);
    this.normalizeCarried(player, inv, slot, item);
    this.applyWeight(player);
  }

  // Long logs outside the carried slot, or not locked, come from crafting or commands: the first one is
  // taken in hand if possible, every other one goes to the ground
  private tickStrays(player: Player, inv: Container): void {
    for (let i = 0; i < inv.size; i++) {
      const item = Carry.item(inv, i);
      if (!Carry.isLongLog(item)) continue;
      const carrySlot = this.carrySlotOf(player);
      if (i === carrySlot && Carry.isCarriedForm(item)) continue;
      const selected = Carry.selectedSlot(player);
      if (carrySlot === undefined && selected === i) {
        this.setCarry(player, i); // already in hand, just not locked
        this.normalizeCarried(player, inv, i, item);
        Sound.to(player, Sounds.LOG_HANDLE);
        Text.send(player, Text.t(Keys.MSG_LOG_TAKEN));
        continue;
      }
      if (carrySlot === undefined && selected !== undefined && Carry.item(inv, selected) === undefined) {
        if (!this.placeCarriedLog(player, inv, selected)) continue; // adopt it: carried form first, then one unit off the stray stack
        Sound.to(player, Sounds.LOG_HANDLE);
        Text.send(player, Text.t(Keys.MSG_LOG_TAKEN));
        if (item.amount <= 1) {
          Carry.setItem(inv, i, undefined);
          continue;
        }
        const rest = item.clone();
        rest.amount = item.amount - 1;
        if (Carry.setItem(inv, i, rest)) this.spillStack(player, inv, i, rest);
        continue;
      }
      this.spillStack(player, inv, i, item);
    }
  }

  // Puts every unit of a stray stack on the ground; whatever cannot be spawned stays in the slot
  private spillStack(player: Player, inv: Container, slot: number, item: ItemStack): void {
    let remaining = Math.max(1, item.amount);
    while (remaining > 0 && this.dropAtFeet(player)) remaining--;
    if (remaining === item.amount) return; // nothing spawned: keep the item, retry next cycle
    let rest: ItemStack | undefined;
    if (remaining > 0) {
      rest = item.clone();
      rest.amount = remaining; // never 0: the API rejects it, and the slot would keep spilling forever
    }
    Carry.setItem(inv, slot, rest);
    Sound.to(player, Sounds.LOG_HANDLE);
    Text.send(player, Text.t(Keys.MSG_LOG_DROPPED));
  }

  // Ground form first, then the slot is cleared
  private dropCarried(player: Player, inv: Container, slot: number): void {
    if (!this.dropAtFeet(player)) return; // position not readable: keep the item, retry next cycle
    Carry.setItem(inv, slot, undefined);
    this.clearCarry(player);
    Sound.to(player, Sounds.LOG_HANDLE);
    Text.send(player, Text.t(Keys.MSG_LOG_DROPPED));
  }

  // A carried stack is exactly one locked, death-proof log; surplus units go to the ground one by one
  private normalizeCarried(player: Player, inv: Container, slot: number, item: ItemStack): void {
    if (!this.slots.has(player.id)) this.setCarry(player, slot);
    let amount = item.amount;
    while (amount > 1 && this.dropAtFeet(player)) amount--;
    if (amount === item.amount && item.lockMode === ItemLockMode.slot && item.keepOnDeath) return;
    const fixed = item.clone();
    fixed.amount = amount;
    fixed.lockMode = ItemLockMode.slot;
    fixed.keepOnDeath = true;
    Carry.setItem(inv, slot, fixed);
  }
}

export const carry = new Carry();
