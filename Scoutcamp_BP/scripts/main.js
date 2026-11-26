// src/main.ts
import { ItemStack as ItemStack4, system as system7, world as world8 } from "@minecraft/server";

// src/breaking.ts
import { world as world7 } from "@minecraft/server";

// src/build.ts
import { system as system5, world as world6 } from "@minecraft/server";

// src/carry.ts
import {
  ItemLockMode,
  ItemStack,
  system as system2,
  world as world2
} from "@minecraft/server";

// src/config.ts
var Config = {
  // Aiming
  USE_RAY_MAX_DISTANCE: 6,
  // how far the aim point is searched when using an item
  PICK_MAX_DISTANCE: 3,
  // a pending piece must be within this distance of the aim ray
  PREVIEW_RAY_MAX_DISTANCE: 8,
  // Intervals
  PREVIEW_INTERVAL_TICKS: 4,
  HUD_INTERVAL_TICKS: 10,
  MARKS_INTERVAL_TICKS: 10,
  CARRY_INTERVAL_TICKS: 4,
  AUDIT_INTERVAL_TICKS: 40,
  // Ranges
  HUD_RANGE: 16,
  // action bar shows the nearest unfinished build within this distance
  MARKS_RANGE: 24,
  // pending pieces are outlined for players within this distance
  OUTLINE_STEP: 0.5,
  // distance between particles along an outline edge
  // Materials
  NAILS_PER_BOARD: 3,
  HAMMER_USES: 64,
  MAX_UNFINISHED_BUILDS_PER_PLAYER: 1,
  // Carry
  CARRY_SLOWNESS_AMPLIFIER: 0,
  // Plan B for the ladder (section 11 of the spec): when true, using a vanilla ladder item near a marked
  // ladder cell makes the script place the ladder block itself, facing the post.
  LADDER_PLAN_B: false,
  // Fall safety: the floor must stay at or below this height above ground (spec: < 3 blocks)
  MAX_FLOOR_HEIGHT: 3
};

// src/ids.ts
var Blocks = {
  STAKE: "scoutcamp:plan_stake",
  POST: "scoutcamp:post",
  DECK: "scoutcamp:deck",
  LADDER: "minecraft:ladder"
};
var BlockStates = {
  PART: "scoutcamp:part",
  // post: "buried" | "middle"
  JOINT: "scoutcamp:joint",
  // deck: "none" | "pos" | "neg" — post tip present, beam leaves it toward +u or -u
  BEAM: "scoutcamp:beam",
  LASHED: "scoutcamp:lashed",
  JOIST: "scoutcamp:joist",
  // "none" | "center" | "offset"
  PLANKS: "scoutcamp:planks",
  // bitmask 0..3 (1 = board A, 2 = board B)
  NAILED: "scoutcamp:nailed",
  // bitmask 0..3
  FACING: "scoutcamp:facing"
};
var Items = {
  PLAN: "scoutcamp:tent_plan",
  LONG_LOG: "scoutcamp:long_log",
  JOIST: "scoutcamp:joist",
  BOARD: "scoutcamp:board",
  ROPE: "scoutcamp:rope",
  NAIL: "scoutcamp:nail",
  HAMMER: "scoutcamp:hammer",
  ROLLED_TENT: "scoutcamp:rolled_tent",
  LADDER: "minecraft:ladder"
};
var Entities = {
  GROUND_LOG: "scoutcamp:ground_log",
  TENT: "scoutcamp:tent"
};
var Particles = {
  WHITE: "scoutcamp:mark_white",
  GREEN: "scoutcamp:mark_green",
  RED: "scoutcamp:mark_red"
};
var Sounds = {
  PLACE_WOOD: { id: "dig.wood", pitch: 1 },
  PLACE_BOARD: { id: "dig.wood", pitch: 1.3 },
  LOG_HANDLE: { id: "hit.wood", pitch: 0.6 },
  LASH: { id: "leashknot.place", pitch: 1 },
  NAIL: { id: "random.anvil_use", pitch: 1.2 },
  STEP_DONE: { id: "random.orb", pitch: 1 },
  TENT_DONE: { id: "random.levelup", pitch: 1 },
  DENIED: { id: "random.click", pitch: 0.5 },
  TOOL_BREAK: { id: "random.break", pitch: 1 }
};
var Props = {
  BUILD_IDS: "scoutcamp:builds",
  BUILD_PREFIX: "scoutcamp:build:",
  NEXT_ID: "scoutcamp:next_id",
  PLAYER_GOT_PLAN: "scoutcamp:got_plan",
  PLAYER_CARRY_SLOT: "scoutcamp:carry_slot"
};
var ScriptEvents = {
  KIT: "scoutcamp:kit",
  PLAN: "scoutcamp:plan",
  SKIP: "scoutcamp:skip",
  RESET: "scoutcamp:reset",
  STATUS: "scoutcamp:status"
};

// src/safe.ts
import {
  world,
  system,
  EquipmentSlot
} from "@minecraft/server";
function floorVec(v) {
  return { x: Math.floor(v.x), y: Math.floor(v.y), z: Math.floor(v.z) };
}
function cellKey(dimensionId, p) {
  return `${dimensionId}|${p.x}|${p.y}|${p.z}`;
}
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
function guarded(label, fn) {
  try {
    fn();
  } catch (e) {
    console.warn(`[scoutcamp] ${label}: ${String(e)}`);
  }
}
function defer(label, fn) {
  system.run(() => guarded(label, fn));
}
function safeGetDimension(id) {
  try {
    return world.getDimension(id);
  } catch {
    return void 0;
  }
}
function inHeightRange(dimension, y) {
  try {
    const r = dimension.heightRange;
    return y >= r.min && y < r.max;
  } catch {
    return false;
  }
}
function safeGetBlock(dimension, pos) {
  try {
    if (!inHeightRange(dimension, Math.floor(pos.y))) return void 0;
    const block = dimension.getBlock(pos);
    if (!block || !block.isValid) return void 0;
    return block;
  } catch {
    return void 0;
  }
}
function getValidPlayer(id) {
  try {
    for (const p of world.getAllPlayers()) {
      if (p.id === id && p.isValid) return p;
    }
  } catch {
  }
  return void 0;
}
function getValidEntity(id) {
  try {
    const e = world.getEntity(id);
    return e && e.isValid ? e : void 0;
  } catch {
    return void 0;
  }
}
function safeGetInventory(player) {
  try {
    const inv = player.getComponent("minecraft:inventory");
    const c = inv?.container;
    return c && c.isValid ? c : void 0;
  } catch {
    return void 0;
  }
}
function safeGetMainhand(player) {
  try {
    return player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
  } catch {
    return void 0;
  }
}
function safeSetMainhand(player, item) {
  try {
    return player.getComponent("minecraft:equippable")?.setEquipment(EquipmentSlot.Mainhand, item) === true;
  } catch {
    return false;
  }
}
function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return void 0;
  }
}
function safeGetWorldProperty(key) {
  try {
    return world.getDynamicProperty(key);
  } catch {
    return void 0;
  }
}
function safeSetWorldProperty(key, value) {
  try {
    world.setDynamicProperty(key, value);
    return true;
  } catch (e) {
    console.warn(`[scoutcamp] setDynamicProperty ${key}: ${String(e)}`);
    return false;
  }
}
function isRecord(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isInt(v) {
  return typeof v === "number" && Number.isInteger(v);
}
function isStringArray(v) {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

// src/sound.ts
function playSoundTo(player, sound) {
  try {
    player.playSound(sound.id, { pitch: sound.pitch, volume: 1 });
  } catch {
  }
}
function playSoundAt(dimension, location, sound) {
  try {
    dimension.playSound(sound.id, location, { pitch: sound.pitch, volume: 1 });
  } catch {
  }
}

// src/text.ts
function toRaw(a) {
  if (typeof a === "object") return a;
  return { text: String(a) };
}
function t(key, ...args) {
  if (args.length === 0) return { translate: key };
  return { translate: key, with: { rawtext: args.map(toRaw) } };
}
var Keys = {
  // Action bar
  BAR_PREVIEW_OK: "scoutcamp.bar.preview_ok",
  BAR_PREVIEW_BAD: "scoutcamp.bar.preview_bad",
  // %s reason
  BAR_STEP: (step) => `scoutcamp.bar.step${step}`,
  // steps 2..9 take %s = count; 10 has none
  BAR_DONE: "scoutcamp.bar.done",
  // Step names (1..10)
  STEP_NAME: (step) => `scoutcamp.step.${step}`,
  // Titles
  TITLE_STEP_DONE: "scoutcamp.title.step_done",
  // %s step name
  TITLE_NEXT: "scoutcamp.title.next",
  // %s next step name
  TITLE_FINISHED: "scoutcamp.title.finished",
  TITLE_FINISHED_SUB: "scoutcamp.title.finished_sub",
  // Chat messages
  MSG_WELCOME: "scoutcamp.msg.welcome",
  MSG_STAKED: "scoutcamp.msg.staked",
  MSG_NO_BUILD_NEAR: "scoutcamp.msg.no_build_near",
  MSG_WRONG_STEP: "scoutcamp.msg.wrong_step",
  // %s current step name
  MSG_MISSING: "scoutcamp.msg.missing",
  // %1$s material, %2$s recipe
  MSG_TOO_FAR: "scoutcamp.msg.too_far",
  MSG_HAND_BUSY: "scoutcamp.msg.hand_busy",
  MSG_ALREADY_CARRYING: "scoutcamp.msg.already_carrying",
  MSG_NEED_NAILS: "scoutcamp.msg.need_nails",
  MSG_REMOVE_FIRST: "scoutcamp.msg.remove_first",
  // %s piece name
  MSG_BLOCKED: "scoutcamp.msg.blocked",
  MSG_HAS_BUILD: "scoutcamp.msg.has_build",
  MSG_PROGRESS: "scoutcamp.msg.progress",
  // %1$s step name, %2$s "x/y"
  MSG_STATUS: "scoutcamp.msg.status",
  // %1$s step number, %2$s step name, %3$s "x/y"
  MSG_STATUS_NEED: "scoutcamp.msg.status_need",
  // %1$s material, %2$s recipe
  MSG_PLAN_RETURNED: "scoutcamp.msg.plan_returned",
  MSG_LOG_TAKEN: "scoutcamp.msg.log_taken",
  MSG_LOG_DROPPED: "scoutcamp.msg.log_dropped",
  MSG_TENT_REMOVED: "scoutcamp.msg.tent_removed",
  MSG_PIECE_REMOVED: "scoutcamp.msg.piece_removed",
  // %s piece name
  MSG_CANNOT_PLACE_HERE: "scoutcamp.msg.cannot_place_here",
  // Preview reasons (%s of BAR_PREVIEW_BAD)
  REASON: (reason) => `scoutcamp.reason.${reason}`,
  // Piece names for MSG_REMOVE_FIRST / MSG_PIECE_REMOVED
  PIECE: (kind) => `scoutcamp.piece.${kind}`,
  // Recipes, for MSG_MISSING (%2$s)
  RECIPE: (itemShort) => `scoutcamp.recipe.${itemShort}`,
  // Debug command feedback
  DEBUG_KIT: "scoutcamp.debug.kit",
  DEBUG_PLAN: "scoutcamp.debug.plan",
  DEBUG_NO_BUILD: "scoutcamp.debug.no_build",
  DEBUG_SKIPPED: "scoutcamp.debug.skipped",
  DEBUG_RESET: "scoutcamp.debug.reset",
  DEBUG_STATUS: "scoutcamp.debug.status",
  // %s json
  DEBUG_NO_PERMISSION: "scoutcamp.debug.no_permission",
  DEBUG_NO_PLAYER: "scoutcamp.debug.no_player"
};
function itemName(itemId) {
  if (itemId === Items.LADDER) return { translate: "tile.ladder.name" };
  return { translate: `item.${itemId}` };
}
function counter(done, total) {
  return `${done}/${total}`;
}
function recipeOf(itemId) {
  const short = itemId.includes(":") ? itemId.slice(itemId.indexOf(":") + 1) : itemId;
  return t(Keys.RECIPE(short));
}
function sendMessage(player, msg) {
  try {
    player.sendMessage(msg);
  } catch {
  }
}
function setActionBar(player, msg) {
  try {
    player.onScreenDisplay.setActionBar(msg);
  } catch {
  }
}
function showTitle(player, title, subtitle) {
  try {
    player.onScreenDisplay.setTitle(title, {
      fadeInDuration: 5,
      stayDuration: 40,
      fadeOutDuration: 10,
      ...subtitle ? { subtitle } : {}
    });
  } catch {
  }
}

// src/carry.ts
var SLOWNESS = "slowness";
var SLOWNESS_TICKS = Config.CARRY_INTERVAL_TICKS * 3 + 10;
var HOTBAR_SIZE = 9;
var SPAWN_LIFT = 0.5;
function isLongLog(item) {
  return item !== void 0 && item.typeId === Items.LONG_LOG;
}
function isCarriedForm(item) {
  return isLongLog(item) && item.lockMode === ItemLockMode.slot;
}
function makeCarriedLog() {
  const item = new ItemStack(Items.LONG_LOG, 1);
  item.lockMode = ItemLockMode.slot;
  item.keepOnDeath = true;
  return item;
}
function isHotbarSlot(v) {
  return isInt(v) && v >= 0 && v < HOTBAR_SIZE;
}
function safeGetItem(inv, slot) {
  try {
    return inv.getItem(slot);
  } catch {
    return void 0;
  }
}
function safeSetItem(inv, slot, item) {
  try {
    inv.setItem(slot, item);
    return true;
  } catch {
    return false;
  }
}
function safeSelectedSlot(player) {
  try {
    const s = player.selectedSlotIndex;
    return isHotbarSlot(s) ? s : void 0;
  } catch {
    return void 0;
  }
}
function safeYaw(player) {
  try {
    return player.getRotation().y;
  } catch {
    return void 0;
  }
}
var Carry = class {
  // player id → hotbar slot holding the carried log (mirrored in Props.PLAYER_CARRY_SLOT)
  slots = /* @__PURE__ */ new Map();
  started = false;
  start() {
    if (this.started) return;
    this.started = true;
    world2.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
      guarded("carry.interact", () => {
        if (ev.target.typeId !== Entities.GROUND_LOG) return;
        ev.cancel = true;
        const playerId = ev.player.id;
        const entityId = ev.target.id;
        defer("carry.pickUp", () => this.pickUp(playerId, entityId));
      });
    });
    world2.afterEvents.entityDie.subscribe(
      (ev) => {
        guarded("carry.die", () => this.onDeath(ev.deadEntity.id));
      },
      { entityTypes: ["minecraft:player"] }
    );
    world2.afterEvents.playerSpawn.subscribe((ev) => {
      if (!ev.initialSpawn) return;
      guarded("carry.spawn", () => this.revalidate(ev.player));
    });
    world2.afterEvents.playerLeave.subscribe((ev) => {
      this.slots.delete(ev.playerId);
    });
    system2.runInterval(() => guarded("carry.tick", () => this.tick()), Config.CARRY_INTERVAL_TICKS);
    guarded("carry.start", () => {
      for (const p of world2.getAllPlayers()) this.revalidate(p);
    });
  }
  // True only when the selected slot really holds the locked log (the map alone is not trusted).
  isCarrying(player) {
    const slot = this.carrySlotOf(player);
    if (slot === void 0) return false;
    if (safeSelectedSlot(player) !== slot) return false;
    const inv = safeGetInventory(player);
    return inv !== void 0 && isCarriedForm(safeGetItem(inv, slot));
  }
  // Removes the carried log from the hand once it has been placed in the build.
  consumeCarriedLog(player) {
    if (!this.isCarrying(player)) return false;
    const slot = this.carrySlotOf(player);
    const inv = safeGetInventory(player);
    if (slot === void 0 || !inv) return false;
    if (!safeSetItem(inv, slot, void 0)) return false;
    this.clearCarry(player);
    return true;
  }
  // Puts a locked log into the selected slot when it is empty and the player carries nothing.
  giveCarriedLog(player) {
    const inv = safeGetInventory(player);
    const selected = safeSelectedSlot(player);
    if (!inv || selected === void 0) return false;
    if (this.liveCarrySlot(player, inv) !== void 0) return false;
    if (safeGetItem(inv, selected) !== void 0) return false;
    return this.placeCarriedLog(player, inv, selected);
  }
  // Spawns a ground log lying at `location` (feet position). False when the position cannot be read or
  // the spawn fails; the caller must then keep the item form.
  spawnGroundLog(dimension, location, yaw) {
    if (!safeGetBlock(dimension, location)) return false;
    try {
      const entity = dimension.spawnEntity(Entities.GROUND_LOG, {
        x: location.x,
        y: location.y + SPAWN_LIFT,
        z: location.z
      });
      if (!entity.isValid) return false;
      if (yaw !== void 0) {
        try {
          entity.setRotation({ x: 0, y: yaw });
        } catch {
        }
      }
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] spawnGroundLog: ${String(e)}`);
      return false;
    }
  }
  // ---- state -------------------------------------------------------------------------------------
  carrySlotOf(player) {
    const inMap = this.slots.get(player.id);
    if (inMap !== void 0) return inMap;
    const persisted = this.persistedSlot(player);
    if (persisted !== void 0) this.slots.set(player.id, persisted);
    return persisted;
  }
  // The carry slot, but only while it still holds a long log; a stale record is forgotten on the spot.
  liveCarrySlot(player, inv) {
    const slot = this.carrySlotOf(player);
    if (slot === void 0) return void 0;
    if (isLongLog(safeGetItem(inv, slot))) return slot;
    this.clearCarry(player);
    return void 0;
  }
  persistedSlot(player) {
    try {
      const v = player.getDynamicProperty(Props.PLAYER_CARRY_SLOT);
      return isHotbarSlot(v) ? v : void 0;
    } catch {
      return void 0;
    }
  }
  setCarry(player, slot) {
    this.slots.set(player.id, slot);
    try {
      player.setDynamicProperty(Props.PLAYER_CARRY_SLOT, slot);
    } catch (e) {
      console.warn(`[scoutcamp] carry slot property: ${String(e)}`);
    }
    this.applyWeight(player);
  }
  clearCarry(player) {
    this.slots.delete(player.id);
    try {
      player.setDynamicProperty(Props.PLAYER_CARRY_SLOT, void 0);
    } catch {
    }
    try {
      player.removeEffect(SLOWNESS);
    } catch {
    }
  }
  applyWeight(player) {
    try {
      player.addEffect(SLOWNESS, SLOWNESS_TICKS, {
        amplifier: Config.CARRY_SLOWNESS_AMPLIFIER,
        showParticles: false
      });
    } catch {
    }
  }
  // Writes a fresh locked log into `slot` and records the carry. Verifies the write before trusting it.
  placeCarriedLog(player, inv, slot) {
    if (!safeSetItem(inv, slot, makeCarriedLog())) return false;
    if (!isCarriedForm(safeGetItem(inv, slot))) return false;
    this.setCarry(player, slot);
    return true;
  }
  // Spawns a ground log at the player's feet, facing the player's yaw.
  dropAtFeet(player) {
    try {
      return this.spawnGroundLog(player.dimension, player.location, safeYaw(player));
    } catch {
      return false;
    }
  }
  // ---- pick up -----------------------------------------------------------------------------------
  pickUp(playerId, entityId) {
    const entity = getValidEntity(entityId);
    if (!entity || entity.typeId !== Entities.GROUND_LOG) return;
    const player = getValidPlayer(playerId);
    if (!player) return;
    const inv = safeGetInventory(player);
    const selected = safeSelectedSlot(player);
    if (!inv || selected === void 0) return;
    if (this.liveCarrySlot(player, inv) !== void 0) {
      sendMessage(player, t(Keys.MSG_ALREADY_CARRYING));
      playSoundTo(player, Sounds.DENIED);
      return;
    }
    if (safeGetItem(inv, selected) !== void 0) {
      sendMessage(player, t(Keys.MSG_HAND_BUSY));
      playSoundTo(player, Sounds.DENIED);
      return;
    }
    if (!this.placeCarriedLog(player, inv, selected)) return;
    try {
      entity.remove();
    } catch (e) {
      console.warn(`[scoutcamp] ground log remove: ${String(e)}`);
      safeSetItem(inv, selected, void 0);
      this.clearCarry(player);
      return;
    }
    playSoundTo(player, Sounds.LOG_HANDLE);
    sendMessage(player, t(Keys.MSG_LOG_TAKEN));
  }
  // ---- death / reconnect -------------------------------------------------------------------------
  onDeath(playerId) {
    const player = getValidPlayer(playerId);
    if (!player) return;
    const slot = this.carrySlotOf(player);
    if (slot === void 0) return;
    const inv = safeGetInventory(player);
    if (!inv) return;
    const item = safeGetItem(inv, slot);
    if (!isLongLog(item)) {
      this.clearCarry(player);
      return;
    }
    let spawned = false;
    try {
      spawned = this.spawnGroundLog(player.dimension, player.location, safeYaw(player));
    } catch {
      spawned = false;
    }
    if (!spawned) return;
    safeSetItem(inv, slot, void 0);
    this.clearCarry(player);
  }
  // Re-checks a persisted carry (reconnect, /reload): keep it, drop it to the ground, or forget it.
  revalidate(player) {
    if (!player.isValid) return;
    const slot = this.carrySlotOf(player);
    if (slot === void 0) return;
    const inv = safeGetInventory(player);
    if (!inv) return;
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
    this.dropCarried(player, inv, slot);
  }
  // ---- interval ----------------------------------------------------------------------------------
  tick() {
    let players;
    try {
      players = world2.getAllPlayers();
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
  tickCarried(player, inv) {
    const slot = this.carrySlotOf(player);
    if (slot === void 0) return;
    const item = safeGetItem(inv, slot);
    if (!isLongLog(item)) {
      this.clearCarry(player);
      return;
    }
    const selected = safeSelectedSlot(player);
    if (selected === void 0) return;
    if (selected !== slot) {
      this.dropCarried(player, inv, slot);
      return;
    }
    this.normalizeCarried(player, inv, slot, item);
    this.applyWeight(player);
  }
  // Long logs outside the carried slot, or not locked, come from crafting or commands: the first one is
  // taken in hand if possible, every other one goes to the ground.
  tickStrays(player, inv) {
    let size;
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
      if (carrySlot === void 0) {
        const selected = safeSelectedSlot(player);
        if (selected === i) {
          this.setCarry(player, i);
          this.normalizeCarried(player, inv, i, item);
          playSoundTo(player, Sounds.LOG_HANDLE);
          sendMessage(player, t(Keys.MSG_LOG_TAKEN));
          continue;
        }
        if (selected !== void 0 && safeGetItem(inv, selected) === void 0) {
          if (!this.placeCarriedLog(player, inv, selected)) continue;
          playSoundTo(player, Sounds.LOG_HANDLE);
          sendMessage(player, t(Keys.MSG_LOG_TAKEN));
          if (item.amount <= 1) {
            safeSetItem(inv, i, void 0);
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
  spillStack(player, inv, slot, item) {
    let remaining = Math.max(1, item.amount);
    while (remaining > 0 && this.dropAtFeet(player)) remaining--;
    if (remaining === item.amount) return;
    if (remaining === 0) {
      safeSetItem(inv, slot, void 0);
    } else {
      const rest = item.clone();
      rest.amount = remaining;
      safeSetItem(inv, slot, rest);
    }
    playSoundTo(player, Sounds.LOG_HANDLE);
    sendMessage(player, t(Keys.MSG_LOG_DROPPED));
  }
  // Ground form first, then the slot is cleared.
  dropCarried(player, inv, slot) {
    if (!this.dropAtFeet(player)) return;
    safeSetItem(inv, slot, void 0);
    this.clearCarry(player);
    playSoundTo(player, Sounds.LOG_HANDLE);
    sendMessage(player, t(Keys.MSG_LOG_DROPPED));
  }
  // A carried stack is exactly one locked, death-proof log.
  normalizeCarried(player, inv, slot, item) {
    if (!this.slots.has(player.id)) this.setCarry(player, slot);
    let amount = item.amount;
    while (amount > 1 && this.dropAtFeet(player)) amount--;
    if (amount === item.amount && item.lockMode === ItemLockMode.slot && item.keepOnDeath) return;
    const fixed = item.clone();
    fixed.amount = amount;
    fixed.lockMode = ItemLockMode.slot;
    fixed.keepOnDeath = true;
    safeSetItem(inv, slot, fixed);
  }
};
var carry = new Carry();

// src/layout.ts
var FACINGS = ["north", "east", "south", "west"];
var STEP_COUNT = 10;
var STEP_ITEM = {
  1: Items.PLAN,
  2: void 0,
  3: Items.LONG_LOG,
  4: Items.LONG_LOG,
  5: Items.ROPE,
  6: Items.JOIST,
  7: Items.LADDER,
  8: Items.BOARD,
  9: Items.HAMMER,
  10: Items.ROLLED_TENT
};
var CORNERS = [
  { u: 0, v: 0 },
  { u: 3, v: 0 },
  { u: 0, v: 3 },
  { u: 3, v: 3 }
];
var STAKE_CELL = { u: 1, v: -1, y: 0 };
var LADDER_U = -1;
var LADDER_V = 0;
var DECK_Y = 2;
var VOLUME = { uMin: -1, uMax: 3, vMin: -1, vMax: 3, yMin: -1, yMax: 5 };
var FOOTPRINT = { uMin: 0, uMax: 3, vMin: 0, vMax: 3 };
var PX = { BEAM_BOTTOM: 1, BEAM_TOP: 7, JOIST_TOP: 12, BOARD_TOP: 16, NAIL_TOP: 17 };
var FLOOR_HEIGHT = DECK_Y + PX.BOARD_TOP / 16;
function range(a, b) {
  const out = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}
function buildPieces() {
  const pieces2 = [];
  pieces2.push({ id: "stake", kind: "stake", step: 1, cells: [STAKE_CELL], center: { u: 1.5, v: -0.5, y: 0.5 } });
  CORNERS.forEach((c, i) => {
    pieces2.push({
      id: `hole_${i}`,
      kind: "hole",
      step: 2,
      cells: [{ u: c.u, v: c.v, y: -1 }],
      center: { u: c.u + 0.5, v: c.v + 0.5, y: -0.5 }
    });
  });
  CORNERS.forEach((c, i) => {
    pieces2.push({
      id: `post_${i}`,
      kind: "post",
      step: 3,
      cells: range(-1, DECK_Y).map((y) => ({ u: c.u, v: c.v, y })),
      center: { u: c.u + 0.5, v: c.v + 0.5, y: 1 },
      deck: { joint: c.u === 0 ? "pos" : "neg" },
      // the beam leaves the corner toward the platform
      consumes: Items.LONG_LOG,
      returns: Items.LONG_LOG
    });
  });
  for (const v of [0, 3]) {
    pieces2.push({
      id: `beam_v${v}`,
      kind: "beam",
      step: 4,
      cells: range(0, 3).map((u) => ({ u, v, y: DECK_Y })),
      center: { u: 2, v: v + 0.5, y: DECK_Y + 0.2 },
      deck: { beam: true },
      consumes: Items.LONG_LOG,
      returns: Items.LONG_LOG
    });
  }
  CORNERS.forEach((c, i) => {
    pieces2.push({
      id: `lash_${i}`,
      kind: "lash",
      step: 5,
      cells: [{ u: c.u, v: c.v, y: DECK_Y }],
      center: { u: c.u + 0.5, v: c.v + 0.5, y: DECK_Y + 0.2 },
      deck: { lashed: true },
      consumes: Items.ROPE,
      returns: Items.ROPE
    });
  });
  const joists = [
    { u: 0, state: "center", cu: 0.5 },
    { u: 1, state: "offset", cu: 2 },
    { u: 3, state: "center", cu: 3.5 }
  ];
  for (const j of joists) {
    pieces2.push({
      id: `joist_u${j.u}`,
      kind: "joist",
      step: 6,
      cells: range(0, 3).map((v) => ({ u: j.u, v, y: DECK_Y })),
      center: { u: j.cu, v: 2, y: DECK_Y + 0.5 },
      deck: { joist: j.state },
      consumes: Items.JOIST,
      returns: Items.JOIST
    });
  }
  for (const y of range(0, 2)) {
    pieces2.push({
      id: `ladder_${y}`,
      kind: "ladder",
      step: 7,
      cells: [{ u: LADDER_U, v: LADDER_V, y }],
      center: { u: LADDER_U + 0.5, v: LADDER_V + 0.5, y: y + 0.5 },
      consumes: Items.LADDER,
      returns: Items.LADDER
    });
  }
  for (const v of range(0, 3)) {
    for (const half of ["a", "b"]) {
      const bit = half === "a" ? 1 : 2;
      const cv = v + (half === "a" ? 0.25 : 0.75);
      pieces2.push({
        id: `board_v${v}_${half}`,
        kind: "board",
        step: 8,
        cells: range(0, 3).map((u) => ({ u, v, y: DECK_Y })),
        center: { u: 2, v: cv, y: DECK_Y + 0.7 },
        deck: { planksBit: bit },
        consumes: Items.BOARD,
        returns: Items.BOARD
      });
    }
  }
  for (const v of range(0, 3)) {
    for (const half of ["a", "b"]) {
      const bit = half === "a" ? 1 : 2;
      const cv = v + (half === "a" ? 0.25 : 0.75);
      pieces2.push({
        id: `nail_v${v}_${half}`,
        kind: "nail",
        step: 9,
        cells: range(0, 3).map((u) => ({ u, v, y: DECK_Y })),
        center: { u: 2, v: cv, y: DECK_Y + 0.8 },
        deck: { nailedBit: bit },
        consumes: Items.NAIL
      });
    }
  }
  pieces2.push({
    id: "tent",
    kind: "tent",
    step: 10,
    cells: [],
    center: { u: 2, v: 2, y: DECK_Y + 1.5 },
    consumes: Items.ROLLED_TENT,
    returns: Items.ROLLED_TENT
  });
  return pieces2;
}
var PIECES = buildPieces();
var PIECE_BY_ID = new Map(PIECES.map((p) => [p.id, p]));
function pieceById(id) {
  return PIECE_BY_ID.get(id);
}
function piecesOfStep(step) {
  return PIECES.filter((p) => p.step === step);
}
function boardOfNail(nail) {
  return nail.kind === "nail" ? pieceById(nail.id.replace("nail_", "board_")) : void 0;
}
function nailOfBoard(board) {
  return board.kind === "board" ? pieceById(board.id.replace("board_", "nail_")) : void 0;
}
var AXES = {
  north: { forward: { x: 0, z: -1 }, right: { x: 1, z: 0 } },
  east: { forward: { x: 1, z: 0 }, right: { x: 0, z: 1 } },
  south: { forward: { x: 0, z: 1 }, right: { x: -1, z: 0 } },
  west: { forward: { x: -1, z: 0 }, right: { x: 0, z: -1 } }
};
function facingFromYaw(yaw) {
  let a = yaw % 360;
  if (a < -180) a += 360;
  if (a > 180) a -= 360;
  if (a >= -45 && a < 45) return "south";
  if (a >= 45 && a < 135) return "west";
  if (a >= -135 && a < -45) return "east";
  return "north";
}
function yawOfFacing(f) {
  switch (f) {
    case "south":
      return 0;
    case "west":
      return 90;
    case "north":
      return 180;
    case "east":
      return -90;
  }
}
function isFacing(v) {
  return typeof v === "string" && FACINGS.includes(v);
}
var Frame = class {
  constructor(origin, facing) {
    this.origin = origin;
    this.facing = facing;
  }
  // Integer world cell for an integer local cell
  cell(c) {
    const a = AXES[this.facing];
    const du = c.u - STAKE_CELL.u;
    const dv = c.v - STAKE_CELL.v;
    return {
      x: this.origin.x + du * a.right.x + dv * a.forward.x,
      y: this.origin.y + c.y,
      z: this.origin.z + du * a.right.z + dv * a.forward.z
    };
  }
  // Fractional world point for a fractional local point (0..1 inside a cell maps to the cell's extent)
  point(p) {
    const a = AXES[this.facing];
    const du = p.u - STAKE_CELL.u;
    const dv = p.v - STAKE_CELL.v;
    const sx = a.right.x + a.forward.x;
    const sz = a.right.z + a.forward.z;
    const fx = a.right.x * du + a.forward.x * dv;
    const fz = a.right.z * du + a.forward.z * dv;
    return {
      x: this.origin.x + fx + (sx < 0 ? 1 : 0),
      y: this.origin.y + p.y,
      z: this.origin.z + fz + (sz < 0 ? 1 : 0)
    };
  }
  // Axis-aligned world box (inclusive integer cells) of the validation volume
  volumeBox() {
    const a = this.cell({ u: VOLUME.uMin, v: VOLUME.vMin, y: VOLUME.yMin });
    const b = this.cell({ u: VOLUME.uMax, v: VOLUME.vMax, y: VOLUME.yMax });
    return {
      min: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), z: Math.min(a.z, b.z) },
      max: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), z: Math.max(a.z, b.z) }
    };
  }
  // World-space axis-aligned box (fractional) covered by a piece, for outlines
  pieceBox(piece) {
    if (piece.cells.length === 0) return void 0;
    let min;
    let max;
    for (const c of piece.cells) {
      const w = this.cell(c);
      min = min ? { x: Math.min(min.x, w.x), y: Math.min(min.y, w.y), z: Math.min(min.z, w.z) } : w;
      max = max ? { x: Math.max(max.x, w.x), y: Math.max(max.y, w.y), z: Math.max(max.z, w.z) } : w;
    }
    if (!min || !max) return void 0;
    return { min: { x: min.x, y: min.y, z: min.z }, max: { x: max.x + 1, y: max.y + 1, z: max.z + 1 } };
  }
  // Center of the platform (for the tent) at a given local y
  platformCenter(y) {
    return this.point({ u: 2, v: 2, y });
  }
  // Fractional local coordinates of a world point (inverse of point())
  localOf(w) {
    const a = AXES[this.facing];
    const sx = a.right.x + a.forward.x;
    const sz = a.right.z + a.forward.z;
    const relX = w.x - this.origin.x - (sx < 0 ? 1 : 0);
    const relZ = w.z - this.origin.z - (sz < 0 ? 1 : 0);
    const lx = sx * relX;
    const lz = sz * relZ;
    const du = a.right.x !== 0 ? lx : lz;
    const dv = a.forward.x !== 0 ? lx : lz;
    return { u: STAKE_CELL.u + du, v: STAKE_CELL.v + dv, y: w.y - this.origin.y };
  }
  // World-space box of a fractional local box (handles axis flips)
  worldBox(b) {
    const a = this.point({ u: b.uMin, v: b.vMin, y: b.yMin });
    const c = this.point({ u: b.uMax, v: b.vMax, y: b.yMax });
    return {
      min: { x: Math.min(a.x, c.x), y: Math.min(a.y, c.y), z: Math.min(a.z, c.z) },
      max: { x: Math.max(a.x, c.x), y: Math.max(a.y, c.y), z: Math.max(a.z, c.z) }
    };
  }
  // The real-size outline of a piece (spec section 8: a hole is 1 cell, a post a column of 4, a beam a row of 4)
  pieceOutline(piece) {
    const b = pieceLocalBox(piece);
    return b ? this.worldBox(b) : void 0;
  }
};
function pieceLocalBox(piece) {
  if (piece.cells.length === 0) return void 0;
  let uMin = Infinity;
  let uMax = -Infinity;
  let vMin = Infinity;
  let vMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const c of piece.cells) {
    uMin = Math.min(uMin, c.u);
    uMax = Math.max(uMax, c.u + 1);
    vMin = Math.min(vMin, c.v);
    vMax = Math.max(vMax, c.v + 1);
    yMin = Math.min(yMin, c.y);
    yMax = Math.max(yMax, c.y + 1);
  }
  const px = (n) => n / 16;
  switch (piece.kind) {
    case "beam":
      return { uMin, uMax, vMin: vMin + px(5), vMax: vMax - px(5), yMin: yMin + px(PX.BEAM_BOTTOM), yMax: yMin + px(PX.BEAM_TOP) };
    case "lash":
      return { uMin: uMin + px(3), uMax: uMax - px(3), vMin: vMin + px(3), vMax: vMax - px(3), yMin, yMax: yMin + px(8) };
    case "joist": {
      const offset = piece.deck?.joist === "offset" ? 0.5 : 0;
      return { uMin: uMin + px(6) + offset, uMax: uMax - px(6) + offset, vMin, vMax, yMin: yMin + px(PX.BEAM_TOP), yMax: yMin + px(PX.JOIST_TOP) };
    }
    case "board":
    case "nail": {
      const bit = piece.deck?.planksBit ?? piece.deck?.nailedBit ?? 1;
      const half = bit === 1 ? { vMin, vMax: vMin + 0.5 } : { vMin: vMin + 0.5, vMax };
      return { uMin, uMax, ...half, yMin: yMin + px(PX.JOIST_TOP), yMax: yMin + px(piece.kind === "nail" ? PX.NAIL_TOP : PX.BOARD_TOP) };
    }
    default:
      return { uMin, uMax, vMin, vMax, yMin, yMax };
  }
}
function boxesOverlap(a, b) {
  return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.y <= b.max.y && a.max.y >= b.min.y && a.min.z <= b.max.z && a.max.z >= b.min.z;
}
function emptyDeck(facing) {
  return { joint: "none", beam: false, lashed: false, joist: "none", planks: 0, nailed: 0, facing };
}
function deckIsEmpty(d) {
  return d.joint === "none" && !d.beam && !d.lashed && d.joist === "none" && d.planks === 0 && d.nailed === 0;
}
function applyContribution(d, c, on) {
  const out = { ...d };
  if (c.joint !== void 0) out.joint = on ? c.joint : "none";
  if (c.beam !== void 0) out.beam = on;
  if (c.lashed !== void 0) out.lashed = on;
  if (c.joist !== void 0) out.joist = on ? c.joist : "none";
  if (c.planksBit !== void 0) out.planks = on ? out.planks | c.planksBit : out.planks & ~c.planksBit;
  if (c.nailedBit !== void 0) out.nailed = on ? out.nailed | c.nailedBit : out.nailed & ~c.nailedBit;
  return out;
}
function deckStatesToRecord(d) {
  return {
    [BlockStates.JOINT]: d.joint,
    [BlockStates.BEAM]: d.beam,
    [BlockStates.LASHED]: d.lashed,
    [BlockStates.JOIST]: d.joist,
    [BlockStates.PLANKS]: d.planks,
    [BlockStates.NAILED]: d.nailed,
    [BlockStates.FACING]: d.facing
  };
}
function deckStatesFromRecord(r, fallbackFacing) {
  const joint = r[BlockStates.JOINT];
  const beam = r[BlockStates.BEAM];
  const lashed = r[BlockStates.LASHED];
  const joist = r[BlockStates.JOIST];
  const planks = r[BlockStates.PLANKS];
  const nailed = r[BlockStates.NAILED];
  const facing = r[BlockStates.FACING];
  if (joint !== "none" && joint !== "pos" && joint !== "neg") return void 0;
  if (typeof beam !== "boolean" || typeof lashed !== "boolean") return void 0;
  if (joist !== "none" && joist !== "center" && joist !== "offset") return void 0;
  if (typeof planks !== "number" || typeof nailed !== "number") return void 0;
  return { joint, beam, lashed, joist, planks, nailed, facing: isFacing(facing) ? facing : fallbackFacing };
}
function deckHas(d, c) {
  if (c.joint !== void 0 && d.joint !== c.joint) return false;
  if (c.beam !== void 0 && !d.beam) return false;
  if (c.lashed !== void 0 && !d.lashed) return false;
  if (c.joist !== void 0 && d.joist !== c.joist) return false;
  if (c.planksBit !== void 0 && (d.planks & c.planksBit) === 0) return false;
  if (c.nailedBit !== void 0 && (d.nailed & c.nailedBit) === 0) return false;
  return true;
}
var BLOCK_OF_KIND = {
  stake: Blocks.STAKE,
  post: Blocks.POST,
  deck: Blocks.DECK
};

// src/hud.ts
import { system as system3, world as world3 } from "@minecraft/server";

// src/store.ts
var Build = class {
  constructor(data) {
    this.data = data;
    this.frame = new Frame(data.origin, data.facing);
    this.placedSet = new Set(data.placed);
  }
  frame;
  placedSet;
  get id() {
    return this.data.id;
  }
  get dimensionId() {
    return this.data.dimension;
  }
  dimension() {
    return safeGetDimension(this.data.dimension);
  }
  isPlaced(pieceId) {
    return this.placedSet.has(pieceId);
  }
  setPlaced(pieceId, on) {
    const had = this.placedSet.has(pieceId);
    if (on === had) return false;
    if (on) this.placedSet.add(pieceId);
    else this.placedSet.delete(pieceId);
    this.data.placed = [...this.placedSet];
    return true;
  }
  placedPieces() {
    const out = [];
    for (const id of this.placedSet) {
      const p = pieceById(id);
      if (p) out.push(p);
    }
    return out;
  }
  // The current step is the first one with a pending piece (spec: breaking a piece moves the build back)
  progress() {
    for (let step = 1; step <= STEP_COUNT; step++) {
      const pieces2 = piecesOfStep(step);
      const done = pieces2.filter((p) => this.placedSet.has(p.id)).length;
      if (done < pieces2.length) return { step, done, total: pieces2.length };
    }
    return { step: STEP_COUNT + 1, done: 1, total: 1 };
  }
  currentStep() {
    return this.progress().step;
  }
  pendingPieces(step) {
    return piecesOfStep(step).filter((p) => !this.placedSet.has(p.id));
  }
  // Highest step that has at least one placed piece (0 when nothing is placed)
  highestPlacedStep() {
    let max = 0;
    for (const p of this.placedPieces()) if (p.step > max) max = p.step;
    return max;
  }
  // Pieces (placed or not) that occupy a world cell
  piecesAt(cell) {
    const out = [];
    for (const p of PIECES) {
      for (const c of p.cells) {
        const w = this.frame.cell(c);
        if (w.x === cell.x && w.y === cell.y && w.z === cell.z) {
          out.push(p);
          break;
        }
      }
    }
    return out;
  }
  toJSON() {
    return JSON.stringify(this.data);
  }
};
function parseBuild(raw) {
  if (!isRecord(raw)) return void 0;
  const { id, dimension, origin, facing, owner, placed, complete, tentEntity } = raw;
  if (typeof id !== "string" || typeof dimension !== "string" || typeof owner !== "string") return void 0;
  if (!isRecord(origin) || !isInt(origin.x) || !isInt(origin.y) || !isInt(origin.z)) return void 0;
  if (!isFacing(facing)) return void 0;
  if (!isStringArray(placed)) return void 0;
  if (typeof complete !== "boolean") return void 0;
  if (tentEntity !== void 0 && typeof tentEntity !== "string") return void 0;
  const validPlaced = placed.filter((p) => pieceById(p) !== void 0);
  const data = {
    id,
    dimension,
    origin: { x: origin.x, y: origin.y, z: origin.z },
    facing,
    owner,
    placed: validPlaced,
    complete
  };
  if (tentEntity !== void 0) data.tentEntity = tentEntity;
  return data;
}
var Store = class {
  builds = /* @__PURE__ */ new Map();
  // world cell → build ids whose pieces (placed or not) occupy that cell
  cellIndex = /* @__PURE__ */ new Map();
  loaded = false;
  load() {
    if (this.loaded) return;
    this.loaded = true;
    const idsRaw = safeGetWorldProperty(Props.BUILD_IDS);
    const ids = typeof idsRaw === "string" ? safeJsonParse(idsRaw) : void 0;
    if (!isStringArray(ids)) {
      if (idsRaw !== void 0) console.warn("[scoutcamp] build list is corrupt; starting empty");
      return;
    }
    for (const id of ids) {
      const raw = safeGetWorldProperty(Props.BUILD_PREFIX + id);
      const data = typeof raw === "string" ? parseBuild(safeJsonParse(raw)) : void 0;
      if (!data) {
        console.warn(`[scoutcamp] build ${id} is corrupt; discarded`);
        safeSetWorldProperty(Props.BUILD_PREFIX + id, void 0);
        continue;
      }
      this.index(new Build(data));
    }
    this.saveIds();
  }
  all() {
    return [...this.builds.values()];
  }
  get(id) {
    return this.builds.get(id);
  }
  nextId() {
    const raw = safeGetWorldProperty(Props.NEXT_ID);
    const n = isInt(raw) ? raw : 1;
    safeSetWorldProperty(Props.NEXT_ID, n + 1);
    return `b${n}`;
  }
  add(data) {
    const build = new Build(data);
    this.index(build);
    this.save(build);
    this.saveIds();
    return build;
  }
  remove(id) {
    const build = this.builds.get(id);
    if (!build) return;
    this.unindex(build);
    safeSetWorldProperty(Props.BUILD_PREFIX + id, void 0);
    this.saveIds();
  }
  save(build) {
    safeSetWorldProperty(Props.BUILD_PREFIX + build.id, build.toJSON());
  }
  // Builds whose pieces occupy a world cell
  buildsAt(dimensionId, cell) {
    const ids = this.cellIndex.get(cellKey(dimensionId, cell));
    if (!ids) return [];
    const out = [];
    for (const id of ids) {
      const b = this.builds.get(id);
      if (b) out.push(b);
    }
    return out;
  }
  // Unfinished build owned by a player, if any
  unfinishedOf(playerId) {
    for (const b of this.builds.values()) if (b.data.owner === playerId && !b.data.complete) return b;
    return void 0;
  }
  // Nearest build (any owner) to a point in a dimension, optionally only unfinished ones
  nearest(dimensionId, point, maxDistance, unfinishedOnly) {
    let best;
    let bestD = maxDistance;
    for (const b of this.builds.values()) {
      if (b.dimensionId !== dimensionId) continue;
      if (unfinishedOnly && b.data.complete) continue;
      const c = b.frame.platformCenter(1);
      const d = Math.hypot(c.x - point.x, c.y - point.y, c.z - point.z);
      if (d <= bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }
  index(build) {
    this.builds.set(build.id, build);
    for (const p of PIECES) {
      for (const c of p.cells) {
        const key = cellKey(build.dimensionId, build.frame.cell(c));
        let set = this.cellIndex.get(key);
        if (!set) {
          set = /* @__PURE__ */ new Set();
          this.cellIndex.set(key, set);
        }
        set.add(build.id);
      }
    }
  }
  unindex(build) {
    this.builds.delete(build.id);
    for (const p of PIECES) {
      for (const c of p.cells) {
        const key = cellKey(build.dimensionId, build.frame.cell(c));
        const set = this.cellIndex.get(key);
        if (!set) continue;
        set.delete(build.id);
        if (set.size === 0) this.cellIndex.delete(key);
      }
    }
  }
  saveIds() {
    safeSetWorldProperty(Props.BUILD_IDS, JSON.stringify([...this.builds.keys()]));
  }
};
var store = new Store();

// src/hud.ts
var MAX_PARTICLES_PER_BOX = 160;
function drawBox(player, box, particle) {
  const { min, max } = box;
  const step = Config.OUTLINE_STEP;
  const xs = axisPoints(min.x, max.x, step);
  const ys = axisPoints(min.y, max.y, step);
  const zs = axisPoints(min.z, max.z, step);
  const points = [];
  for (const x of xs) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) points.push({ x, y, z });
  for (const y of ys) for (const x of [min.x, max.x]) for (const z of [min.z, max.z]) points.push({ x, y, z });
  for (const z of zs) for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) points.push({ x, y, z });
  const stride = Math.max(1, Math.ceil(points.length / MAX_PARTICLES_PER_BOX));
  for (let i = 0; i < points.length; i += stride) {
    const p = points[i];
    if (!p) continue;
    try {
      player.spawnParticle(particle, p);
    } catch {
      return;
    }
  }
}
function axisPoints(a, b, step) {
  const out = [];
  const n = Math.max(1, Math.round((b - a) / step));
  for (let i = 0; i <= n; i++) out.push(a + (b - a) * i / n);
  return out;
}
function barForProgress(progress) {
  if (progress.step > STEP_COUNT) return t(Keys.BAR_DONE);
  if (progress.step === 1 || progress.step === STEP_COUNT) return t(Keys.BAR_STEP(progress.step));
  return t(Keys.BAR_STEP(progress.step), String(progress.done));
}
var completedAt = /* @__PURE__ */ new Map();
var DONE_BAR_TICKS = 1200;
function markCompleted(build) {
  completedAt.set(build.id, system3.currentTick);
}
function announceChange(build, before, actor) {
  const after = build.progress();
  const dim = build.dimension();
  const at = build.frame.platformCenter(1);
  if (after.step > STEP_COUNT && before.step <= STEP_COUNT) return;
  if (after.step > before.step) {
    if (dim) playSoundAt(dim, at, Sounds.STEP_DONE);
    const doneName = t(Keys.STEP_NAME(before.step));
    const next = after.step <= STEP_COUNT ? t(Keys.TITLE_NEXT, t(Keys.STEP_NAME(after.step))) : void 0;
    for (const p of playersNear(build, Config.HUD_RANGE)) showTitle(p, t(Keys.TITLE_STEP_DONE, doneName), next);
  } else if (actor && after.step === before.step && after.done !== before.done && after.step <= STEP_COUNT) {
    sendMessage(actor, t(Keys.MSG_PROGRESS, t(Keys.STEP_NAME(after.step)), counter(after.done, after.total)));
  }
}
function playersNear(build, range2) {
  const out = [];
  const c = build.frame.platformCenter(1);
  try {
    for (const p of world3.getAllPlayers()) {
      if (!p.isValid || p.dimension.id !== build.dimensionId) continue;
      const l = p.location;
      if (Math.hypot(l.x - c.x, l.y - c.y, l.z - c.z) <= range2) out.push(p);
    }
  } catch {
  }
  return out;
}
function denied(player) {
  playSoundTo(player, Sounds.DENIED);
}
var Hud = class {
  start() {
    system3.runInterval(() => guarded("hud.bar", () => this.updateBars()), Config.HUD_INTERVAL_TICKS);
    system3.runInterval(() => guarded("hud.marks", () => this.drawMarks()), Config.MARKS_INTERVAL_TICKS);
  }
  updateBars() {
    for (const player of world3.getAllPlayers()) {
      if (!player.isValid) continue;
      if (safeGetMainhand(player)?.typeId === Items.PLAN) continue;
      const build = store.nearest(player.dimension.id, player.location, Config.HUD_RANGE, true);
      if (build) {
        setActionBar(player, barForProgress(build.progress()));
        continue;
      }
      const done = store.nearest(player.dimension.id, player.location, Config.HUD_RANGE, false);
      if (done && done.data.complete) {
        const when = completedAt.get(done.id);
        if (when !== void 0 && system3.currentTick - when < DONE_BAR_TICKS) setActionBar(player, t(Keys.BAR_DONE));
      }
    }
  }
  drawMarks() {
    for (const build of store.all()) {
      if (build.data.complete) continue;
      const players = playersNear(build, Config.MARKS_RANGE);
      if (players.length === 0) continue;
      const progress = build.progress();
      if (progress.step > STEP_COUNT) continue;
      const boxes = build.pendingPieces(progress.step).map((p) => build.frame.pieceOutline(p)).filter((b) => b !== void 0);
      if (progress.step === STEP_COUNT) {
        boxes.push(build.frame.worldBox({ uMin: 0, uMax: 4, vMin: 0, vMax: 4, yMin: FLOOR_HEIGHT, yMax: FLOOR_HEIGHT }));
      }
      for (const player of players) for (const box of boxes) drawBox(player, box, Particles.WHITE);
    }
  }
};
var hud = new Hud();

// src/pieces.ts
import { BlockPermutation, ItemStack as ItemStack2, LiquidType } from "@minecraft/server";
function isFreeCell(block) {
  try {
    if (block.isAir) return true;
    if (block.isLiquid) return false;
    if (block.typeId.startsWith("scoutcamp:")) return false;
    return block.canBeDestroyedByLiquidSpread(LiquidType.Water);
  } catch {
    return false;
  }
}
function readDeck(block, fallbackFacing) {
  if (block.typeId !== Blocks.DECK) return void 0;
  try {
    return deckStatesFromRecord(block.permutation.getAllStates(), fallbackFacing);
  } catch {
    return void 0;
  }
}
function setDeck(block, states) {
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
function setPost(block, part) {
  try {
    block.setPermutation(BlockPermutation.resolve(Blocks.POST, { [BlockStates.PART]: part }));
    return true;
  } catch (e) {
    console.warn(`[scoutcamp] setPost: ${String(e)}`);
    return false;
  }
}
function setAir(block) {
  try {
    block.setType("minecraft:air");
  } catch (e) {
    console.warn(`[scoutcamp] setAir: ${String(e)}`);
  }
}
function ladderFacingDirection(facing) {
  switch (facing) {
    case "north":
      return 4;
    case "east":
      return 2;
    case "south":
      return 5;
    case "west":
      return 3;
  }
}
function placeLadderBlock(block, facing) {
  try {
    block.setPermutation(BlockPermutation.resolve(Blocks.LADDER, { facing_direction: ladderFacingDirection(facing) }));
    return true;
  } catch (e) {
    console.warn(`[scoutcamp] placeLadder: ${String(e)}`);
    return false;
  }
}
function readCells(build, piece) {
  const dim = build.dimension();
  if (!dim) return void 0;
  const out = [];
  for (const c of piece.cells) {
    const cell = build.frame.cell(c);
    const block = safeGetBlock(dim, cell);
    if (!block) return void 0;
    out.push({ cell, block });
  }
  return out;
}
function canPlace(build, piece) {
  const reads = readCells(build, piece);
  if (!reads) return "unreadable";
  for (const { block } of reads) {
    if (piece.deck) {
      const deck = readDeck(block, build.data.facing);
      if (deck) {
        if (deckHas(deck, piece.deck)) return "blocked";
        continue;
      }
    }
    if (!isFreeCell(block)) return "blocked";
  }
  return "ok";
}
function writePiece(build, piece) {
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
function erasePiece(build, piece) {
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
function isIntact(build, piece) {
  if (piece.kind === "tent") return void 0;
  const reads = readCells(build, piece);
  if (!reads) return void 0;
  const facing = build.data.facing;
  for (const { cell, block } of reads) {
    const localY = cell.y - build.data.origin.y;
    switch (piece.kind) {
      case "stake":
        if (block.typeId !== Blocks.STAKE) return false;
        break;
      case "hole":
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
function dropReturns(build, piece) {
  const dim = build.dimension();
  if (!dim || !piece.returns) return;
  const at = build.frame.point(piece.center);
  if (piece.returns === Items.LONG_LOG) {
    carry.spawnGroundLog(dim, { x: at.x, y: Math.floor(at.y) + 0.1, z: at.z }, yawOfFacing(build.data.facing) + (piece.kind === "beam" ? 90 : 0));
    return;
  }
  spawnItemAt(dim, piece.returns, 1, at);
}
function spawnItemAt(dim, itemId, amount, at) {
  try {
    dim.spawnItem(new ItemStack2(itemId, amount), at);
    return true;
  } catch (e) {
    console.warn(`[scoutcamp] spawnItem ${itemId}: ${String(e)}`);
    return false;
  }
}
function piecesRemovedWith(piece, build) {
  const out = [piece];
  if (piece.kind === "board") {
    const nail = nailOfBoard(piece);
    if (nail && build.isPlaced(nail.id)) out.unshift(nail);
  }
  return out;
}

// src/tent.ts
import { world as world4 } from "@minecraft/server";
var TENT_HEIGHT = 3;
function tentIsIntact(build) {
  const id = build.data.tentEntity;
  if (!id) return false;
  const e = getValidEntity(id);
  return e !== void 0 && e.typeId === Entities.TENT;
}
function placeTent(build, actor) {
  const dim = build.dimension();
  const piece = pieceById("tent");
  if (!dim || !piece) return false;
  const at = build.frame.platformCenter(FLOOR_HEIGHT + TENT_HEIGHT);
  if (!safeGetBlock(dim, at)) return false;
  if (build.data.tentEntity && tentIsIntact(build)) return false;
  const yaw = yawOfFacing(build.data.facing) + 90;
  try {
    const entity = dim.spawnEntity(Entities.TENT, at, { initialRotation: yaw });
    entity.setRotation({ x: 0, y: yaw });
    build.data.tentEntity = entity.id;
  } catch (e) {
    console.warn(`[scoutcamp] spawn tent: ${String(e)}`);
    return false;
  }
  build.setPlaced(piece.id, true);
  build.data.complete = true;
  store.save(build);
  const stake = pieceById("stake");
  if (stake) erasePiece(build, stake);
  playSoundAt(dim, at, Sounds.TENT_DONE);
  celebrate(build);
  for (const p of playersNear(build, 24)) showTitle(p, t(Keys.TITLE_FINISHED), t(Keys.TITLE_FINISHED_SUB));
  if (actor) sendMessage(actor, t(Keys.BAR_DONE));
  return true;
}
function celebrate(build) {
  const dim = build.dimension();
  if (!dim) return;
  const c = build.frame.platformCenter(FLOOR_HEIGHT + 1);
  for (let i = 0; i < 24; i++) {
    try {
      dim.spawnParticle("minecraft:villager_happy", { x: c.x + (Math.random() - 0.5) * 4, y: c.y + Math.random() * 2.5, z: c.z + (Math.random() - 0.5) * 4 });
    } catch {
      return;
    }
  }
}
function removeTent(build, returnItem, actor) {
  const before = build.progress();
  const piece = pieceById("tent");
  const id = build.data.tentEntity;
  const entity = id ? getValidEntity(id) : void 0;
  const dim = build.dimension();
  const at = entity?.location ?? build.frame.platformCenter(FLOOR_HEIGHT + 1);
  if (entity) {
    try {
      entity.remove();
    } catch {
    }
  }
  build.data.tentEntity = void 0;
  if (piece) build.setPlaced(piece.id, false);
  build.data.complete = false;
  store.save(build);
  const stake = pieceById("stake");
  if (stake && canPlace(build, stake) === "ok") writePiece(build, stake);
  if (dim && returnItem) spawnItemAt(dim, Items.ROLLED_TENT, 1, at);
  if (actor) sendMessage(actor, t(Keys.MSG_TENT_REMOVED));
  pieces.afterChange(build, before, actor);
}
var Tent = class {
  start() {
    world4.afterEvents.entityHitEntity.subscribe((ev) => {
      guarded("tent.hit", () => {
        const hit = ev.hitEntity;
        if (!hit.isValid || hit.typeId !== Entities.TENT) return;
        const player = ev.damagingEntity;
        const actor = player.typeId === "minecraft:player" ? player : void 0;
        const build = store.all().find((b) => b.data.tentEntity === hit.id);
        if (!build) {
          hit.remove();
          return;
        }
        removeTent(build, true, actor);
      });
    });
  }
};
var tent = new Tent();

// src/preview.ts
import { system as system4, world as world5, LiquidType as LiquidType2 } from "@minecraft/server";
var REASON_ORDER = ["quota", "height", "unreadable", "uneven", "undiggable", "blocked", "overlap"];
var DIGGABLE_TAGS = ["dirt", "sand", "gravel", "grass"];
var DIGGABLE_TYPES = /* @__PURE__ */ new Set([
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
  "minecraft:grass_path"
]);
function isSolidGround(block) {
  try {
    if (block.isAir || block.isLiquid) return false;
    if (block.canBeDestroyedByLiquidSpread(LiquidType2.Water)) return false;
    return true;
  } catch {
    return false;
  }
}
function isDiggable(block) {
  try {
    if (block.typeId === "minecraft:bedrock" || block.typeId.startsWith("scoutcamp:")) return false;
    if (DIGGABLE_TYPES.has(block.typeId)) return true;
    return DIGGABLE_TAGS.some((tag) => block.hasTag(tag));
  } catch {
    return false;
  }
}
function checkSite(frame, dimension, player) {
  const reasons = /* @__PURE__ */ new Set();
  const badCells = [];
  if (player && store.unfinishedOf(player.id)) reasons.add("quota");
  const box = frame.volumeBox();
  if (!inHeightRange(dimension, box.min.y) || !inHeightRange(dimension, box.max.y)) {
    reasons.add("height");
    return { ok: false, reason: "height", badCells };
  }
  const cells = /* @__PURE__ */ new Map();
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
  const at = (c) => cells.get(`${c.u}|${c.v}|${c.y}`);
  const groundCells = [];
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
  for (const corner of CORNERS) {
    const c = { u: corner.u, v: corner.v, y: -1 };
    const b = at(c);
    if (b && isSolidGround(b) && !isDiggable(b)) {
      reasons.add("undiggable");
      badCells.push(frame.cell(c));
    }
  }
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
function candidateFrame(player) {
  try {
    const hit = player.getBlockFromViewDirection({ maxDistance: Config.PREVIEW_RAY_MAX_DISTANCE, includeLiquidBlocks: false, includePassableBlocks: false });
    if (!hit) return void 0;
    const b = hit.block.location;
    const origin = { x: Math.floor(b.x), y: Math.floor(b.y) + 1, z: Math.floor(b.z) };
    return new Frame(origin, facingFromYaw(player.getRotation().y));
  } catch {
    return void 0;
  }
}
var Preview = class {
  start() {
    system4.runInterval(() => guarded("preview.tick", () => this.tick()), Config.PREVIEW_INTERVAL_TICKS);
  }
  tick() {
    for (const player of world5.getAllPlayers()) {
      if (!player.isValid) continue;
      if (safeGetMainhand(player)?.typeId !== Items.PLAN) continue;
      this.showFor(player);
    }
  }
  showFor(player) {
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
  tryStake(player) {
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
      complete: false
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
    }
    playSoundAt(dim, frame.origin, Sounds.PLACE_WOOD);
    sendMessage(player, t(Keys.MSG_STAKED));
    pieces.afterChange(build, before, player);
  }
};
var preview = new Preview();

// src/build.ts
var USE_RANGE_TO_BUILD = 14;
function kindSound(kind) {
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
function countItems(container, itemId) {
  let n = 0;
  for (let i = 0; i < container.size; i++) {
    try {
      const it = container.getItem(i);
      if (it && it.typeId === itemId) n += it.amount;
    } catch {
    }
  }
  return n;
}
function removeItems(container, itemId, amount) {
  if (countItems(container, itemId) < amount) return false;
  let left = amount;
  for (let i = 0; i < container.size && left > 0; i++) {
    try {
      const it = container.getItem(i);
      if (!it || it.typeId !== itemId) continue;
      const take = Math.min(left, it.amount);
      left -= take;
      if (it.amount - take <= 0) container.setItem(i, void 0);
      else {
        it.amount -= take;
        container.setItem(i, it);
      }
    } catch {
    }
  }
  return left === 0;
}
var Pieces = class {
  // Writes the piece into the world and records it. Tells the actor when the spot is blocked.
  place(build, piece, actor) {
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
  remove(build, piece, actor) {
    const before = build.progress();
    if (piece.kind === "stake") {
      erasePiece(build, piece);
      dropReturns(build, { ...piece, returns: Items.PLAN });
      store.remove(build.id);
      if (actor) sendMessage(actor, t(Keys.MSG_PLAN_RETURNED));
      const dim2 = build.dimension();
      if (dim2) playSoundAt(dim2, build.frame.point(piece.center), Sounds.PLACE_WOOD);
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
  consumeHeldItem(player, itemId) {
    const held = safeGetMainhand(player);
    if (!held || held.typeId !== itemId) return false;
    if (held.amount > 1) {
      held.amount -= 1;
      return safeSetMainhand(player, held);
    }
    return safeSetMainhand(player, void 0);
  }
  // Shared epilogue after any change: persist, announce step changes, keep the complete flag honest
  afterChange(build, before, actor) {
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
  syncWithWorld(build, actor) {
    const before = build.progress();
    let changed = false;
    for (const piece of PIECES) {
      if (piece.kind === "tent") {
        if (build.isPlaced(piece.id) && !tentIsIntact(build)) {
          build.setPlaced(piece.id, false);
          build.data.tentEntity = void 0;
          changed = true;
        }
        continue;
      }
      if (piece.kind === "stake" && build.data.complete) continue;
      const intact = isIntact(build, piece);
      if (intact === void 0) continue;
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
};
var pieces = new Pieces();
var Builder = class {
  lastUseTick = /* @__PURE__ */ new Map();
  start() {
    world6.afterEvents.itemUse.subscribe((ev) => {
      guarded("build.itemUse", () => {
        const player = ev.source;
        if (!player.isValid) return;
        this.handleUse(player, ev.itemStack, void 0);
      });
    });
    world6.afterEvents.playerInteractWithBlock.subscribe((ev) => {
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
      world6.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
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
            const p = world6.getAllPlayers().find((x) => x.id === id && x.isValid);
            if (!p) return;
            this.placeWithFeedback(build, piece, p);
          });
        });
      });
    }
    world6.afterEvents.playerBreakBlock.subscribe((ev) => {
      guarded("build.afterBreak", () => this.syncAt(ev.block, ev.player));
    });
    world6.afterEvents.playerPlaceBlock.subscribe((ev) => {
      guarded("build.afterPlace", () => this.syncAt(ev.block, ev.player));
    });
    system5.runInterval(() => guarded("build.audit", () => this.audit()), Config.AUDIT_INTERVAL_TICKS);
  }
  syncAt(block, player) {
    for (const build of store.buildsAt(block.dimension.id, block.location)) {
      system5.run(() => guarded("build.sync", () => void pieces.syncWithWorld(build, player.isValid ? player : void 0)));
    }
  }
  audit() {
    for (const build of store.all()) {
      if (playersNear(build, Config.MARKS_RANGE * 2).length === 0) continue;
      pieces.syncWithWorld(build);
    }
  }
  nearestBuild(player) {
    return store.nearest(player.dimension.id, player.location, USE_RANGE_TO_BUILD, true);
  }
  // Both itemUse (air) and playerInteractWithBlock (block) can fire for one click: handle the first only
  handleUse(player, item, block) {
    void block;
    const isAddonItem = item.typeId.startsWith("scoutcamp:");
    if (!isAddonItem) return;
    const tick = system5.currentTick;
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
  nailBoardPlaced(build, nail) {
    const board = boardOfNail(nail);
    return board !== void 0 && build.isPlaced(board.id);
  }
  // Places the piece, consumes materials, plays the sound and announces progress
  placeWithFeedback(build, piece, player) {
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
  consumeFor(piece, player) {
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
      case void 0:
        break;
      default:
        pieces.consumeHeldItem(player, piece.consumes);
    }
  }
  wearHammer(player) {
    const held = safeGetMainhand(player);
    if (!held || held.typeId !== Items.HAMMER) return;
    try {
      const dur = held.getComponent("minecraft:durability");
      if (!dur) return;
      if (dur.damage + 1 >= dur.maxDurability) {
        safeSetMainhand(player, void 0);
        playSoundTo(player, Sounds.TOOL_BREAK);
      } else {
        dur.damage += 1;
        safeSetMainhand(player, held);
      }
    } catch {
    }
  }
  // The pending piece closest to the player's line of sight (up to USE_RAY_MAX_DISTANCE, cut at the first block hit)
  pickByAim(player, build, candidates) {
    let head;
    let dir;
    try {
      head = player.getHeadLocation();
      dir = player.getViewDirection();
    } catch {
      return void 0;
    }
    let maxD = Config.USE_RAY_MAX_DISTANCE;
    try {
      const hit = player.getBlockFromViewDirection({ maxDistance: Config.USE_RAY_MAX_DISTANCE, includePassableBlocks: false, includeLiquidBlocks: false });
      if (hit) {
        const hp = { x: hit.block.x + hit.faceLocation.x, y: hit.block.y + hit.faceLocation.y, z: hit.block.z + hit.faceLocation.z };
        maxD = Math.min(maxD, distance(head, hp) + 0.75);
      }
    } catch {
    }
    const samples = [];
    for (let d = 0; d <= maxD; d += 0.25) samples.push({ x: head.x + dir.x * d, y: head.y + dir.y * d, z: head.z + dir.z * d });
    let best;
    let bestD = Config.PICK_MAX_DISTANCE;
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
  showStatus(player, stakeBlock) {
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
};
var builder = new Builder();
function forceCompleteStep(build, operator) {
  const before = build.progress();
  if (before.step > STEP_COUNT) return 0;
  let n = 0;
  for (const piece of build.pendingPieces(before.step)) {
    if (piece.kind === "tent") {
      if (placeTent(build, operator)) n++;
      continue;
    }
    if (piece.kind === "hole") {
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

// src/breaking.ts
function effectiveStep(piece) {
  return piece.kind === "nail" ? 8 : piece.step;
}
function highestEffectiveStep(build) {
  let step = 0;
  let kind = "stake";
  for (const p of build.placedPieces()) {
    const s = effectiveStep(p);
    if (s > step) {
      step = s;
      kind = p.kind === "nail" ? "board" : p.kind;
    }
  }
  return { step, kind };
}
function pickBoard(build, boards, player) {
  if (boards.length === 1) return boards[0];
  try {
    const hit = player.getBlockFromViewDirection({ maxDistance: 8 });
    if (hit) {
      const local = build.frame.localOf({ x: hit.block.x + hit.faceLocation.x, y: hit.block.y + hit.faceLocation.y, z: hit.block.z + hit.faceLocation.z });
      const frac = local.v - Math.floor(local.v);
      const wanted = frac < 0.5 ? 1 : 2;
      const match = boards.find((b) => b.deck?.planksBit === wanted);
      if (match) return match;
    }
  } catch {
  }
  return boards[boards.length - 1];
}
var Breaking = class {
  start() {
    world7.beforeEvents.playerBreakBlock.subscribe((ev) => {
      guarded("breaking.before", () => this.onBreak(ev.block, ev.player, () => ev.cancel = true));
    });
  }
  onBreak(block, player, cancel) {
    const cell = floorVec(block.location);
    const builds = store.buildsAt(block.dimension.id, cell);
    for (const build of builds) {
      const here = build.piecesAt(cell).filter((p) => build.isPlaced(p.id) && p.kind !== "nail");
      if (here.length === 0) continue;
      const top = Math.max(...here.map(effectiveStep));
      const candidates = here.filter((p) => effectiveStep(p) === top);
      const piece = candidates[0]?.kind === "board" ? pickBoard(build, candidates, player) : candidates[0];
      if (!piece) continue;
      cancel();
      const highest = highestEffectiveStep(build);
      if (effectiveStep(piece) < highest.step) {
        const id2 = player.id;
        defer("breaking.deny", () => {
          const p = getValidPlayer(id2);
          if (!p) return;
          sendMessage(p, t(Keys.MSG_REMOVE_FIRST, t(Keys.PIECE(highest.kind))));
          denied(p);
        });
        return;
      }
      const id = player.id;
      defer("breaking.remove", () => {
        const current = store.get(build.id);
        if (!current || !current.isPlaced(piece.id)) return;
        pieces.remove(current, piece, getValidPlayer(id));
      });
      return;
    }
  }
};
var breaking = new Breaking();

// src/debug.ts
import { ItemStack as ItemStack3, PlayerPermissionLevel, system as system6 } from "@minecraft/server";
var NEAR = 32;
function give(player, itemId, amount) {
  const inv = safeGetInventory(player);
  if (!inv) return;
  let left = amount;
  while (left > 0) {
    const n = Math.min(left, 64);
    left -= n;
    try {
      const rest = inv.addItem(new ItemStack3(itemId, n));
      if (rest) player.dimension.spawnItem(rest, player.location);
    } catch (e) {
      console.warn(`[scoutcamp] give ${itemId}: ${String(e)}`);
      return;
    }
  }
}
function nearestBuild(player) {
  return store.nearest(player.dimension.id, player.location, NEAR, false);
}
function kit(player) {
  give(player, Items.PLAN, 1);
  give(player, Items.JOIST, 3);
  give(player, Items.BOARD, 8);
  give(player, Items.ROPE, 4);
  give(player, Items.NAIL, 24);
  give(player, Items.HAMMER, 1);
  give(player, Items.LADDER, 3);
  give(player, Items.ROLLED_TENT, 1);
  give(player, "minecraft:iron_shovel", 1);
  const base = player.location;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    carry.spawnGroundLog(player.dimension, { x: base.x + Math.cos(a) * 2.5, y: base.y + 0.5, z: base.z + Math.sin(a) * 2.5 }, a * 180 / Math.PI);
  }
  sendMessage(player, t(Keys.DEBUG_KIT));
}
function reset(player) {
  const build = nearestBuild(player);
  if (!build) {
    sendMessage(player, t(Keys.DEBUG_NO_BUILD));
    return;
  }
  if (build.data.tentEntity) removeTent(build, false);
  for (const piece of build.placedPieces()) erasePiece(build, piece);
  store.remove(build.id);
  sendMessage(player, t(Keys.DEBUG_RESET));
}
var Debug = class {
  start() {
    system6.afterEvents.scriptEventReceive.subscribe(
      (ev) => {
        guarded("debug.command", () => {
          const source = ev.sourceEntity;
          if (!source || source.typeId !== "minecraft:player") {
            console.warn("[scoutcamp] scriptevent needs a player source");
            return;
          }
          const player = source;
          if (!player.isValid) return;
          if (player.playerPermissionLevel < PlayerPermissionLevel.Operator) {
            sendMessage(player, t(Keys.DEBUG_NO_PERMISSION));
            return;
          }
          switch (ev.id) {
            case ScriptEvents.KIT:
              kit(player);
              break;
            case ScriptEvents.PLAN:
              give(player, Items.PLAN, 1);
              sendMessage(player, t(Keys.DEBUG_PLAN));
              break;
            case ScriptEvents.SKIP: {
              const build = store.nearest(player.dimension.id, player.location, NEAR, true);
              if (!build) {
                sendMessage(player, t(Keys.DEBUG_NO_BUILD));
                return;
              }
              forceCompleteStep(build, player);
              sendMessage(player, t(Keys.DEBUG_SKIPPED));
              break;
            }
            case ScriptEvents.RESET:
              reset(player);
              break;
            case ScriptEvents.STATUS: {
              const build = nearestBuild(player);
              if (!build) {
                sendMessage(player, t(Keys.DEBUG_NO_BUILD));
                return;
              }
              const p = build.progress();
              sendMessage(player, t(Keys.DEBUG_STATUS, `step ${p.step} (${p.done}/${p.total}) ${build.toJSON()}`));
              break;
            }
            default:
              break;
          }
        });
      },
      { namespaces: ["scoutcamp"] }
    );
  }
};
var debug = new Debug();

// src/main.ts
var started = false;
function startAll() {
  if (started) return;
  started = true;
  guarded("store.load", () => store.load());
  guarded("carry.start", () => carry.start());
  guarded("builder.start", () => builder.start());
  guarded("preview.start", () => preview.start());
  guarded("hud.start", () => hud.start());
  guarded("breaking.start", () => breaking.start());
  guarded("tent.start", () => tent.start());
  guarded("debug.start", () => debug.start());
  console.log("[scoutcamp] started");
}
world8.afterEvents.worldLoad.subscribe(() => startAll());
world8.afterEvents.playerSpawn.subscribe((ev) => {
  if (!ev.initialSpawn) return;
  const id = ev.player.id;
  system7.runTimeout(() => {
    guarded("welcome", () => {
      const player = getValidPlayer(id);
      if (!player) return;
      if (player.getDynamicProperty(Props.PLAYER_GOT_PLAN) === true) return;
      const inv = safeGetInventory(player);
      if (!inv) return;
      const rest = inv.addItem(new ItemStack4(Items.PLAN, 1));
      if (rest) player.dimension.spawnItem(rest, player.location);
      player.setDynamicProperty(Props.PLAYER_GOT_PLAN, true);
      sendMessage(player, t(Keys.MSG_WELCOME));
    });
  }, 40);
});
