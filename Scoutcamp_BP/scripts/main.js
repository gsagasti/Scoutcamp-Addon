// src/main.ts
import { ItemStack as ItemStack4, system as system7, world as world8 } from "@minecraft/server";

// src/systems/breaking.ts
import { world as world4 } from "@minecraft/server";

// src/systems/hud.ts
import { system as system3, world as world3 } from "@minecraft/server";

// src/util/config.ts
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

// src/util/ids.ts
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
  // deck: "none" | "vneg" | "vpos" — post tip present, notch facing the outer side in v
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

// src/domain/layout.ts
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
  // Fractional world point for a fractional local point. Local cell c spans [c, c+1) and maps to world cell
  // w = origin + s*(c - stake) spanning [w, w+1); along an axis with sign s = -1 the fraction flips, which is
  // the same as adding 1 to s*(l - stake).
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
  // Fractional local coordinates of a world point (inverse of point())
  localOf(w) {
    const a = AXES[this.facing];
    const sx = a.right.x + a.forward.x;
    const sz = a.right.z + a.forward.z;
    const lx = sx * (w.x - this.origin.x - (sx < 0 ? 1 : 0));
    const lz = sz * (w.z - this.origin.z - (sz < 0 ? 1 : 0));
    const du = a.right.x !== 0 ? lx : lz;
    const dv = a.forward.x !== 0 ? lx : lz;
    return { u: STAKE_CELL.u + du, v: STAKE_CELL.v + dv, y: w.y - this.origin.y };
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
  // World-space box of a fractional local box (handles axis flips)
  worldBox(b) {
    const a = this.point({ u: b.uMin, v: b.vMin, y: b.yMin });
    const c = this.point({ u: b.uMax, v: b.vMax, y: b.yMax });
    return {
      min: { x: Math.min(a.x, c.x), y: Math.min(a.y, c.y), z: Math.min(a.z, c.z) },
      max: { x: Math.max(a.x, c.x), y: Math.max(a.y, c.y), z: Math.max(a.z, c.z) }
    };
  }
  // Center of the platform at a given local y
  platformCenter(y) {
    return this.point({ u: 2, v: 2, y });
  }
};
function boxesOverlap(a, b) {
  return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.y <= b.max.y && a.max.y >= b.min.y && a.min.z <= b.max.z && a.max.z >= b.min.z;
}

// src/domain/pieces.ts
import { BlockPermutation, ItemStack as ItemStack2, LiquidType } from "@minecraft/server";

// src/systems/carry.ts
import {
  ItemLockMode,
  ItemStack,
  system as system2,
  world as world2
} from "@minecraft/server";

// src/util/safe.ts
import {
  world,
  system,
  EquipmentSlot
} from "@minecraft/server";
var Vec = class {
  static floor(v) {
    return { x: Math.floor(v.x), y: Math.floor(v.y), z: Math.floor(v.z) };
  }
  static key(dimensionId, p) {
    return `${dimensionId}|${p.x}|${p.y}|${p.z}`;
  }
  static distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  }
  static center(p) {
    return { x: p.x + 0.5, y: p.y + 0.5, z: p.z + 0.5 };
  }
};
var Safe = class _Safe {
  // Runs fn and logs instead of throwing. Used around every event handler and interval body.
  static guarded(label, fn) {
    try {
      fn();
    } catch (e) {
      console.warn(`[scoutcamp] ${label}: ${String(e)}`);
    }
  }
  // Defers a world change out of a before-event (read-only) context
  static defer(label, fn) {
    system.run(() => _Safe.guarded(label, fn));
  }
  static dimension(id) {
    try {
      return world.getDimension(id);
    } catch {
      return void 0;
    }
  }
  static inHeightRange(dimension, y) {
    try {
      const r = dimension.heightRange;
      return y >= r.min && y < r.max;
    } catch {
      return false;
    }
  }
  // undefined when the chunk is not loaded, the position is out of the world or the API throws
  static block(dimension, pos) {
    try {
      if (!_Safe.inHeightRange(dimension, Math.floor(pos.y))) return void 0;
      const block = dimension.getBlock(pos);
      return block && block.isValid ? block : void 0;
    } catch {
      return void 0;
    }
  }
  // A player by id, only while they are still in the world
  static player(id) {
    try {
      for (const p of world.getAllPlayers()) if (p.id === id && p.isValid) return p;
    } catch {
    }
    return void 0;
  }
  static entity(id) {
    try {
      const e = world.getEntity(id);
      return e && e.isValid ? e : void 0;
    } catch {
      return void 0;
    }
  }
  static inventory(player) {
    try {
      const c = player.getComponent("minecraft:inventory")?.container;
      return c && c.isValid ? c : void 0;
    } catch {
      return void 0;
    }
  }
  static mainhand(player) {
    try {
      return player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
    } catch {
      return void 0;
    }
  }
  static setMainhand(player, item) {
    try {
      return player.getComponent("minecraft:equippable")?.setEquipment(EquipmentSlot.Mainhand, item) === true;
    } catch {
      return false;
    }
  }
  static json(text) {
    try {
      return JSON.parse(text);
    } catch {
      return void 0;
    }
  }
  static worldProperty(key) {
    try {
      return world.getDynamicProperty(key);
    } catch {
      return void 0;
    }
  }
  static setWorldProperty(key, value) {
    try {
      world.setDynamicProperty(key, value);
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] setDynamicProperty ${key}: ${String(e)}`);
      return false;
    }
  }
  // Shape checks for data parsed from JSON
  static isRecord(v) {
    return typeof v === "object" && v !== null && !Array.isArray(v);
  }
  static isInt(v) {
    return typeof v === "number" && Number.isInteger(v);
  }
  static isStringArray(v) {
    return Array.isArray(v) && v.every((x) => typeof x === "string");
  }
};

// src/util/text.ts
var Keys = {
  // Action bar
  BAR_PREVIEW_OK: "scoutcamp.bar.preview_ok",
  BAR_PREVIEW_BAD: "scoutcamp.bar.preview_bad",
  // %s reason
  BAR_STEP: (step) => `scoutcamp.bar.step${step}`,
  // steps 2..9 take %s = count; 1 and 10 have none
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
var Text = class _Text {
  // { translate: key, with: { rawtext: [...] } } — params are %s / %1$s %2$s in the lang file
  static t(key, ...args) {
    if (args.length === 0) return { translate: key };
    return { translate: key, with: { rawtext: args.map(_Text.raw) } };
  }
  static raw(a) {
    return typeof a === "object" ? a : { text: String(a) };
  }
  // Localized item name (vanilla key format for addon items: item.<id>)
  static itemName(itemId) {
    if (itemId === Items.LADDER) return { translate: "tile.ladder.name" };
    return { translate: `item.${itemId}` };
  }
  static recipeOf(itemId) {
    const short = itemId.includes(":") ? itemId.slice(itemId.indexOf(":") + 1) : itemId;
    return _Text.t(Keys.RECIPE(short));
  }
  // "x/y"
  static counter(done, total) {
    return `${done}/${total}`;
  }
  static send(player, msg) {
    try {
      player.sendMessage(msg);
    } catch {
    }
  }
  static actionBar(player, msg) {
    try {
      player.onScreenDisplay.setActionBar(msg);
    } catch {
    }
  }
  static title(player, title, subtitle) {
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
};

// src/util/sound.ts
var Sound = class {
  // Only this player hears it (feedback for their own action)
  static to(player, sound) {
    try {
      player.playSound(sound.id, { pitch: sound.pitch, volume: 1 });
    } catch {
    }
  }
  // Everybody nearby hears it (a piece being placed)
  static at(dimension, location, sound) {
    try {
      dimension.playSound(sound.id, location, { pitch: sound.pitch, volume: 1 });
    } catch {
    }
  }
};

// src/systems/carry.ts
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
  return Safe.isInt(v) && v >= 0 && v < HOTBAR_SIZE;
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
      Safe.guarded("carry.interact", () => {
        if (ev.target.typeId !== Entities.GROUND_LOG) return;
        ev.cancel = true;
        const playerId = ev.player.id;
        const entityId = ev.target.id;
        Safe.defer("carry.pickUp", () => this.pickUp(playerId, entityId));
      });
    });
    world2.afterEvents.entityDie.subscribe(
      (ev) => {
        Safe.guarded("carry.die", () => this.onDeath(ev.deadEntity.id));
      },
      { entityTypes: ["minecraft:player"] }
    );
    world2.afterEvents.playerSpawn.subscribe((ev) => {
      if (!ev.initialSpawn) return;
      Safe.guarded("carry.spawn", () => this.revalidate(ev.player));
    });
    world2.afterEvents.playerLeave.subscribe((ev) => {
      this.slots.delete(ev.playerId);
    });
    system2.runInterval(() => Safe.guarded("carry.tick", () => this.tick()), Config.CARRY_INTERVAL_TICKS);
    Safe.guarded("carry.start", () => {
      for (const p of world2.getAllPlayers()) this.revalidate(p);
    });
  }
  // True only when the selected slot really holds the locked log (the map alone is not trusted).
  isCarrying(player) {
    const slot = this.carrySlotOf(player);
    if (slot === void 0) return false;
    if (safeSelectedSlot(player) !== slot) return false;
    const inv = Safe.inventory(player);
    return inv !== void 0 && isCarriedForm(safeGetItem(inv, slot));
  }
  // Removes the carried log from the hand once it has been placed in the build.
  consumeCarriedLog(player) {
    if (!this.isCarrying(player)) return false;
    const slot = this.carrySlotOf(player);
    const inv = Safe.inventory(player);
    if (slot === void 0 || !inv) return false;
    if (!safeSetItem(inv, slot, void 0)) return false;
    this.clearCarry(player);
    return true;
  }
  // Puts a locked log into the selected slot when it is empty and the player carries nothing.
  giveCarriedLog(player) {
    const inv = Safe.inventory(player);
    const selected = safeSelectedSlot(player);
    if (!inv || selected === void 0) return false;
    if (this.liveCarrySlot(player, inv) !== void 0) return false;
    if (safeGetItem(inv, selected) !== void 0) return false;
    return this.placeCarriedLog(player, inv, selected);
  }
  // Spawns a ground log lying at `location` (feet position). False when the position cannot be read or
  // the spawn fails; the caller must then keep the item form.
  spawnGroundLog(dimension, location, yaw) {
    if (!Safe.block(dimension, location)) return false;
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
    const entity = Safe.entity(entityId);
    if (!entity || entity.typeId !== Entities.GROUND_LOG) return;
    const player = Safe.player(playerId);
    if (!player) return;
    const inv = Safe.inventory(player);
    const selected = safeSelectedSlot(player);
    if (!inv || selected === void 0) return;
    if (this.liveCarrySlot(player, inv) !== void 0) {
      Text.send(player, Text.t(Keys.MSG_ALREADY_CARRYING));
      Sound.to(player, Sounds.DENIED);
      return;
    }
    if (safeGetItem(inv, selected) !== void 0) {
      Text.send(player, Text.t(Keys.MSG_HAND_BUSY));
      Sound.to(player, Sounds.DENIED);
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
    Sound.to(player, Sounds.LOG_HANDLE);
    Text.send(player, Text.t(Keys.MSG_LOG_TAKEN));
  }
  // ---- death / reconnect -------------------------------------------------------------------------
  onDeath(playerId) {
    const player = Safe.player(playerId);
    if (!player) return;
    const slot = this.carrySlotOf(player);
    if (slot === void 0) return;
    const inv = Safe.inventory(player);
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
    const inv = Safe.inventory(player);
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
      Safe.guarded("carry.player", () => {
        if (!player.isValid) return;
        const inv = Safe.inventory(player);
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
          Sound.to(player, Sounds.LOG_HANDLE);
          Text.send(player, Text.t(Keys.MSG_LOG_TAKEN));
          continue;
        }
        if (selected !== void 0 && safeGetItem(inv, selected) === void 0) {
          if (!this.placeCarriedLog(player, inv, selected)) continue;
          Sound.to(player, Sounds.LOG_HANDLE);
          Text.send(player, Text.t(Keys.MSG_LOG_TAKEN));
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
    Sound.to(player, Sounds.LOG_HANDLE);
    Text.send(player, Text.t(Keys.MSG_LOG_DROPPED));
  }
  // Ground form first, then the slot is cleared.
  dropCarried(player, inv, slot) {
    if (!this.dropAtFeet(player)) return;
    safeSetItem(inv, slot, void 0);
    this.clearCarry(player);
    Sound.to(player, Sounds.LOG_HANDLE);
    Text.send(player, Text.t(Keys.MSG_LOG_DROPPED));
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

// src/domain/pieces.ts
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
function setAir(block) {
  try {
    block.setType("minecraft:air");
    return true;
  } catch (e) {
    console.warn(`[scoutcamp] setAir: ${String(e)}`);
    return false;
  }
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
var DeckCell = class _DeckCell {
  constructor(joint, beam, lashed, joist, planks, nailed, facing) {
    this.joint = joint;
    this.beam = beam;
    this.lashed = lashed;
    this.joist = joist;
    this.planks = planks;
    this.nailed = nailed;
    this.facing = facing;
  }
  static empty(facing) {
    return new _DeckCell("none", false, false, "none", 0, 0, facing);
  }
  // undefined when the block is not a deck block or its states have an unexpected shape
  static fromBlock(block, fallbackFacing) {
    if (block.typeId !== Blocks.DECK) return void 0;
    try {
      const r = block.permutation.getAllStates();
      const joint = r[BlockStates.JOINT];
      const beam = r[BlockStates.BEAM];
      const lashed = r[BlockStates.LASHED];
      const joist = r[BlockStates.JOIST];
      const planks = r[BlockStates.PLANKS];
      const nailed = r[BlockStates.NAILED];
      const facing = r[BlockStates.FACING];
      if (joint !== "none" && joint !== "vneg" && joint !== "vpos") return void 0;
      if (typeof beam !== "boolean" || typeof lashed !== "boolean") return void 0;
      if (joist !== "none" && joist !== "center" && joist !== "offset") return void 0;
      if (typeof planks !== "number" || typeof nailed !== "number") return void 0;
      return new _DeckCell(joint, beam, lashed, joist, planks, nailed, isFacing(facing) ? facing : fallbackFacing);
    } catch {
      return void 0;
    }
  }
  get isEmpty() {
    return this.joint === "none" && !this.beam && !this.lashed && this.joist === "none" && this.planks === 0 && this.nailed === 0;
  }
  has(c) {
    if (c.joint !== void 0 && this.joint !== c.joint) return false;
    if (c.beam !== void 0 && !this.beam) return false;
    if (c.lashed !== void 0 && !this.lashed) return false;
    if (c.joist !== void 0 && this.joist !== c.joist) return false;
    if (c.planksBit !== void 0 && (this.planks & c.planksBit) === 0) return false;
    if (c.nailedBit !== void 0 && (this.nailed & c.nailedBit) === 0) return false;
    return true;
  }
  add(c) {
    if (c.joint !== void 0) this.joint = c.joint;
    if (c.beam !== void 0) this.beam = true;
    if (c.lashed !== void 0) this.lashed = true;
    if (c.joist !== void 0) this.joist = c.joist;
    if (c.planksBit !== void 0) this.planks |= c.planksBit;
    if (c.nailedBit !== void 0) this.nailed |= c.nailedBit;
    return this;
  }
  remove(c) {
    if (c.joint !== void 0) this.joint = "none";
    if (c.beam !== void 0) this.beam = false;
    if (c.lashed !== void 0) this.lashed = false;
    if (c.joist !== void 0) this.joist = "none";
    if (c.planksBit !== void 0) this.planks &= ~c.planksBit;
    if (c.nailedBit !== void 0) this.nailed &= ~c.nailedBit;
    return this;
  }
  // Writes the cell to the world: a deck permutation, or air when nothing is left
  applyTo(block) {
    if (this.isEmpty) return setAir(block);
    try {
      block.setPermutation(
        BlockPermutation.resolve(Blocks.DECK, {
          [BlockStates.JOINT]: this.joint,
          [BlockStates.BEAM]: this.beam,
          [BlockStates.LASHED]: this.lashed,
          [BlockStates.JOIST]: this.joist,
          [BlockStates.PLANKS]: this.planks,
          [BlockStates.NAILED]: this.nailed,
          [BlockStates.FACING]: this.facing
        })
      );
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] deck permutation: ${String(e)}`);
      return false;
    }
  }
};
var Piece = class {
  constructor(id, step, cells, center) {
    this.id = id;
    this.step = step;
    this.cells = cells;
    this.center = center;
  }
  consumes = void 0;
  // item used up when the piece is placed
  returns = void 0;
  // item given back when it is removed
  countedFromWorld = false;
  // holes and ladders: the world says whether they are "placed"
  sound = Sounds.PLACE_WOOD;
  // Step used for the disassembly order (nails come off with their board)
  get effectiveStep() {
    return this.step;
  }
  // Pieces that come off together with this one, this one last
  removedWith(build) {
    void build;
    return [this];
  }
  // Fractional local box of the piece, for the particle outlines (spec section 8)
  outline() {
    if (this.cells.length === 0) return void 0;
    let uMin = Infinity;
    let uMax = -Infinity;
    let vMin = Infinity;
    let vMax = -Infinity;
    let yMin = Infinity;
    let yMax = -Infinity;
    for (const c of this.cells) {
      uMin = Math.min(uMin, c.u);
      uMax = Math.max(uMax, c.u + 1);
      vMin = Math.min(vMin, c.v);
      vMax = Math.max(vMax, c.v + 1);
      yMin = Math.min(yMin, c.y);
      yMax = Math.max(yMax, c.y + 1);
    }
    return { uMin, uMax, vMin, vMax, yMin, yMax };
  }
  // All cells read safely; undefined when any of them cannot be read
  readCells(build) {
    const dim = build.dimension();
    if (!dim) return void 0;
    const out = [];
    for (const local of this.cells) {
      const cell = build.frame.cell(local);
      const block = Safe.block(dim, cell);
      if (!block) return void 0;
      out.push({ local, cell, block });
    }
    return out;
  }
  // Can the piece go into the world right now?
  canPlace(build) {
    const reads = this.readCells(build);
    if (!reads) return "unreadable";
    for (const r of reads) if (!this.cellIsFree(r, build)) return "blocked";
    return "ok";
  }
  cellIsFree(r, build) {
    void build;
    return isFreeCell(r.block);
  }
  // Writes the piece into the world. Assumes canPlace returned "ok" in this same tick.
  write(build) {
    const reads = this.readCells(build);
    if (!reads) return false;
    let ok = true;
    for (const r of reads) ok = this.writeCell(r, build) && ok;
    return ok;
  }
  // Removes the piece from the world (all its cells, or only its states where the cell is shared)
  erase(build) {
    const reads = this.readCells(build);
    if (!reads) return false;
    for (const r of reads) this.eraseCell(r, build);
    return true;
  }
  // Is the piece still in the world? undefined = cells unreadable (leave the build alone)
  isIntact(build) {
    const reads = this.readCells(build);
    if (!reads) return void 0;
    for (const r of reads) if (!this.cellIsIntact(r, build)) return false;
    return true;
  }
  // Debug "skip": put the piece in no matter what the player did
  force(build) {
    return this.canPlace(build) === "ok" && this.write(build);
  }
  // Gives the material back at the piece's center
  dropReturns(build) {
    const dim = build.dimension();
    if (!dim || !this.returns) return;
    spawnItemAt(dim, this.returns, 1, build.frame.point(this.center));
  }
};
var StakePiece = class extends Piece {
  kind = "stake";
  returns = Items.PLAN;
  constructor() {
    super("stake", 1, [STAKE_CELL], { u: STAKE_CELL.u + 0.5, v: STAKE_CELL.v + 0.5, y: 0.5 });
  }
  writeCell(r) {
    try {
      r.block.setType(Blocks.STAKE);
      return true;
    } catch {
      return false;
    }
  }
  eraseCell(r) {
    if (r.block.typeId === Blocks.STAKE) setAir(r.block);
  }
  cellIsIntact(r) {
    return r.block.typeId === Blocks.STAKE;
  }
};
var HolePiece = class extends Piece {
  kind = "hole";
  countedFromWorld = true;
  constructor(index, corner) {
    super(`hole_${index}`, 2, [{ u: corner.u, v: corner.v, y: -1 }], { u: corner.u + 0.5, v: corner.v + 0.5, y: -0.5 });
  }
  force(build) {
    return this.write(build);
  }
  writeCell(r) {
    return setAir(r.block);
  }
  eraseCell() {
  }
  cellIsIntact(r) {
    return r.block.isAir || r.block.typeId === Blocks.POST;
  }
};
var DeckPiece = class extends Piece {
  constructor(id, step, cells, center, deck) {
    super(id, step, cells, center);
    this.deck = deck;
  }
  deckCell(r, build) {
    return DeckCell.fromBlock(r.block, build.data.facing);
  }
  cellIsFree(r, build) {
    const cell = this.deckCell(r, build);
    if (cell) return !cell.has(this.deck);
    return isFreeCell(r.block);
  }
  writeCell(r, build) {
    const cell = this.deckCell(r, build) ?? DeckCell.empty(build.data.facing);
    return cell.add(this.deck).applyTo(r.block);
  }
  eraseCell(r, build) {
    const cell = this.deckCell(r, build);
    if (cell) cell.remove(this.deck).applyTo(r.block);
  }
  cellIsIntact(r, build) {
    const cell = this.deckCell(r, build);
    return cell !== void 0 && cell.has(this.deck);
  }
};
var LogPiece = class extends DeckPiece {
  consumes = Items.LONG_LOG;
  returns = Items.LONG_LOG;
  dropReturns(build) {
    const dim = build.dimension();
    if (!dim) return;
    const at = build.frame.point(this.center);
    carry.spawnGroundLog(dim, { x: at.x, y: Math.floor(at.y) + 0.1, z: at.z }, yawOfFacing(build.data.facing) + this.dropYawOffset);
  }
};
var PostPiece = class extends LogPiece {
  kind = "post";
  constructor(index, corner) {
    super(
      `post_${index}`,
      3,
      range(-1, DECK_Y).map((y) => ({ u: corner.u, v: corner.v, y })),
      { u: corner.u + 0.5, v: corner.v + 0.5, y: 1 },
      { joint: corner.v === 0 ? "vneg" : "vpos" }
      // the notch faces away from the platform
    );
  }
  get dropYawOffset() {
    return 0;
  }
  cellIsFree(r, build) {
    return r.local.y < DECK_Y ? isFreeCell(r.block) : super.cellIsFree(r, build);
  }
  writeCell(r, build) {
    if (r.local.y >= DECK_Y) return super.writeCell(r, build);
    try {
      r.block.setPermutation(BlockPermutation.resolve(Blocks.POST, { [BlockStates.PART]: r.local.y < 0 ? "buried" : "middle" }));
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] post permutation: ${String(e)}`);
      return false;
    }
  }
  eraseCell(r, build) {
    if (r.local.y >= DECK_Y) super.eraseCell(r, build);
    else if (r.block.typeId === Blocks.POST) setAir(r.block);
  }
  cellIsIntact(r, build) {
    return r.local.y >= DECK_Y ? super.cellIsIntact(r, build) : r.block.typeId === Blocks.POST;
  }
};
var BeamPiece = class extends LogPiece {
  kind = "beam";
  constructor(v) {
    super(`beam_v${v}`, 4, range(0, 3).map((u) => ({ u, v, y: DECK_Y })), { u: 2, v: v + 0.5, y: DECK_Y + 0.25 }, { beam: true });
  }
  get dropYawOffset() {
    return 90;
  }
  outline() {
    const b = super.outline();
    if (!b) return void 0;
    return { ...b, vMin: b.vMin + 5 / 16, vMax: b.vMax - 5 / 16, yMin: b.yMin + PX.BEAM_BOTTOM / 16, yMax: b.yMin + PX.BEAM_TOP / 16 };
  }
};
var LashPiece = class extends DeckPiece {
  kind = "lash";
  consumes = Items.ROPE;
  returns = Items.ROPE;
  sound = Sounds.LASH;
  constructor(index, corner) {
    super(`lash_${index}`, 5, [{ u: corner.u, v: corner.v, y: DECK_Y }], { u: corner.u + 0.5, v: corner.v + 0.5, y: DECK_Y + 0.25 }, { lashed: true });
  }
  outline() {
    const b = super.outline();
    if (!b) return void 0;
    const in3 = 3 / 16;
    return { uMin: b.uMin + in3, uMax: b.uMax - in3, vMin: b.vMin + in3, vMax: b.vMax - in3, yMin: b.yMin, yMax: b.yMin + 0.5 };
  }
};
var JoistPiece = class extends DeckPiece {
  kind = "joist";
  consumes = Items.JOIST;
  returns = Items.JOIST;
  constructor(u, state, centerU) {
    super(`joist_u${u}`, 6, range(0, 3).map((v) => ({ u, v, y: DECK_Y })), { u: centerU, v: 2, y: DECK_Y + 0.6 }, { joist: state });
  }
  outline() {
    const b = super.outline();
    if (!b) return void 0;
    const offset = this.deck.joist === "offset" ? 0.5 : 0;
    return { ...b, uMin: b.uMin + 6 / 16 + offset, uMax: b.uMax - 6 / 16 + offset, yMin: b.yMin + PX.BEAM_TOP / 16, yMax: b.yMin + PX.JOIST_TOP / 16 };
  }
};
var LadderPiece = class _LadderPiece extends Piece {
  kind = "ladder";
  consumes = Items.LADDER;
  returns = Items.LADDER;
  countedFromWorld = true;
  constructor(y) {
    super(`ladder_${y}`, 7, [{ u: LADDER_U, v: LADDER_V, y }], { u: LADDER_U + 0.5, v: LADDER_V + 0.5, y: y + 0.5 });
  }
  // Vanilla ladder state facing_direction: 2 north, 3 south, 4 west, 5 east = the direction its front faces.
  // The ladder leans on the post at +u, so it faces -u.
  static facingDirection(facing) {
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
  writeCell(r, build) {
    try {
      r.block.setPermutation(BlockPermutation.resolve(Blocks.LADDER, { facing_direction: _LadderPiece.facingDirection(build.data.facing) }));
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] ladder: ${String(e)}`);
      return false;
    }
  }
  eraseCell(r) {
    if (r.block.typeId === Blocks.LADDER) setAir(r.block);
  }
  cellIsIntact(r) {
    return r.block.typeId === Blocks.LADDER;
  }
};
var BoardPiece = class extends DeckPiece {
  constructor(v, half) {
    const bit = half === "a" ? 1 : 2;
    super(`board_v${v}_${half}`, 8, range(0, 3).map((u) => ({ u, v, y: DECK_Y })), { u: 2, v: v + (half === "a" ? 0.25 : 0.75), y: DECK_Y + 0.8 }, { planksBit: bit });
    this.v = v;
    this.half = half;
  }
  kind = "board";
  consumes = Items.BOARD;
  returns = Items.BOARD;
  sound = Sounds.PLACE_BOARD;
  get nailId() {
    return `nail_v${this.v}_${this.half}`;
  }
  // Its nails come off with it (and are lost)
  removedWith(build) {
    const nail = build.layout.byId(this.nailId);
    return nail && build.isPlaced(nail.id) ? [nail, this] : [this];
  }
  outline() {
    return boardBox(this.cells, this.half, PX.BOARD_TOP);
  }
};
var NailPiece = class extends DeckPiece {
  constructor(v, half) {
    const bit = half === "a" ? 1 : 2;
    super(`nail_v${v}_${half}`, 9, range(0, 3).map((u) => ({ u, v, y: DECK_Y })), { u: 2, v: v + (half === "a" ? 0.25 : 0.75), y: DECK_Y + 0.9 }, { nailedBit: bit });
    this.v = v;
    this.half = half;
  }
  kind = "nail";
  consumes = Items.NAIL;
  sound = Sounds.NAIL;
  get boardId() {
    return `board_v${this.v}_${this.half}`;
  }
  // For the disassembly order nails are part of their board
  get effectiveStep() {
    return 8;
  }
  outline() {
    return boardBox(this.cells, this.half, PX.NAIL_TOP);
  }
};
function boardBox(cells, half, topPx) {
  const first = cells[0];
  if (!first) return void 0;
  const vMin = first.v + (half === "a" ? 0 : 0.5);
  return { uMin: 0, uMax: 4, vMin, vMax: vMin + 0.5, yMin: first.y + PX.JOIST_TOP / 16, yMax: first.y + topPx / 16 };
}
var TentPiece = class _TentPiece extends Piece {
  kind = "tent";
  consumes = Items.ROLLED_TENT;
  returns = Items.ROLLED_TENT;
  static HEIGHT = 3;
  // ridge above the floor, in blocks
  constructor() {
    super("tent", 10, [], { u: 2, v: 2, y: FLOOR_HEIGHT + 1 });
  }
  ridge(build) {
    return build.frame.platformCenter(FLOOR_HEIGHT + _TentPiece.HEIGHT);
  }
  // The model's ridge runs along its z axis; the build's forward yaw would align it with v, and we want it
  // along u so the open ends face the ladder side: hence the extra 90 degrees.
  yaw(build) {
    return yawOfFacing(build.data.facing) + 90;
  }
  canPlace(build) {
    const dim = build.dimension();
    if (!dim || !Safe.block(dim, this.ridge(build))) return "unreadable";
    return this.isIntact(build) ? "blocked" : "ok";
  }
  write(build) {
    const dim = build.dimension();
    if (!dim) return false;
    const yaw = this.yaw(build);
    try {
      const entity = dim.spawnEntity(Entities.TENT, this.ridge(build), { initialRotation: yaw });
      entity.setRotation({ x: 0, y: yaw });
      build.data.tentEntity = entity.id;
    } catch (e) {
      console.warn(`[scoutcamp] spawn tent: ${String(e)}`);
      return false;
    }
    build.layout.stake.erase(build);
    return true;
  }
  erase(build) {
    const id = build.data.tentEntity;
    const entity = id ? Safe.entity(id) : void 0;
    if (entity) {
      try {
        entity.remove();
      } catch {
      }
    }
    build.data.tentEntity = void 0;
    const stake = build.layout.stake;
    if (stake.canPlace(build) === "ok") stake.write(build);
    return true;
  }
  isIntact(build) {
    const id = build.data.tentEntity;
    if (!id) return false;
    const e = Safe.entity(id);
    return e !== void 0 && e.typeId === Entities.TENT;
  }
  dropReturns(build) {
    const dim = build.dimension();
    if (!dim) return;
    spawnItemAt(dim, Items.ROLLED_TENT, 1, build.frame.platformCenter(FLOOR_HEIGHT + 1));
  }
  writeCell() {
    return true;
  }
  eraseCell() {
  }
  cellIsIntact() {
    return true;
  }
};
var Layout = class {
  pieces;
  stake;
  tent;
  byIdMap;
  constructor() {
    this.stake = new StakePiece();
    this.tent = new TentPiece();
    const pieces = [this.stake];
    CORNERS.forEach((c, i) => pieces.push(new HolePiece(i, c)));
    CORNERS.forEach((c, i) => pieces.push(new PostPiece(i, c)));
    for (const v of [0, 3]) pieces.push(new BeamPiece(v));
    CORNERS.forEach((c, i) => pieces.push(new LashPiece(i, c)));
    pieces.push(new JoistPiece(0, "center", 0.5), new JoistPiece(1, "offset", 2), new JoistPiece(3, "center", 3.5));
    for (const y of range(0, 2)) pieces.push(new LadderPiece(y));
    for (const v of range(0, 3)) for (const half of ["a", "b"]) pieces.push(new BoardPiece(v, half));
    for (const v of range(0, 3)) for (const half of ["a", "b"]) pieces.push(new NailPiece(v, half));
    pieces.push(this.tent);
    this.pieces = pieces;
    this.byIdMap = new Map(pieces.map((p) => [p.id, p]));
  }
  byId(id) {
    return this.byIdMap.get(id);
  }
  ofStep(step) {
    return this.pieces.filter((p) => p.step === step);
  }
};
var layout = new Layout();

// src/domain/store.ts
var Build = class {
  constructor(data) {
    this.data = data;
    this.frame = new Frame(data.origin, data.facing);
    this.placedSet = new Set(data.placed);
  }
  frame;
  layout = layout;
  placedSet;
  get id() {
    return this.data.id;
  }
  get dimensionId() {
    return this.data.dimension;
  }
  dimension() {
    return Safe.dimension(this.data.dimension);
  }
  // ---- state ----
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
    return this.layout.pieces.filter((p) => this.placedSet.has(p.id));
  }
  // The current step is the first one with a pending piece, so removing a piece moves the build back
  progress() {
    for (let step = 1; step <= STEP_COUNT; step++) {
      const pieces = this.layout.ofStep(step);
      const done = pieces.filter((p) => this.placedSet.has(p.id)).length;
      if (done < pieces.length) return { step, done, total: pieces.length };
    }
    return { step: STEP_COUNT + 1, done: 1, total: 1 };
  }
  currentStep() {
    return this.progress().step;
  }
  pendingPieces(step) {
    return this.layout.ofStep(step).filter((p) => !this.placedSet.has(p.id));
  }
  // The latest placed step, as the disassembly order sees it (nails count with their board)
  highestEffectiveStep() {
    let step = 0;
    let kind = "stake";
    for (const p of this.placedPieces()) {
      if (p.effectiveStep > step) {
        step = p.effectiveStep;
        kind = p.kind === "nail" ? "board" : p.kind;
      }
    }
    return { step, kind };
  }
  // Pieces (placed or not) that occupy a world cell
  piecesAt(cell) {
    const out = [];
    for (const p of this.layout.pieces) {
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
  // ---- operations ----
  // Writes the piece into the world and records it. Tells the actor when the spot is blocked.
  place(piece, actor) {
    const before = this.progress();
    const result = piece.canPlace(this);
    if (result !== "ok") {
      if (actor) {
        Text.send(actor, Text.t(result === "blocked" ? Keys.MSG_BLOCKED : Keys.MSG_CANNOT_PLACE_HERE));
        hud.denied(actor);
      }
      return false;
    }
    if (!piece.write(this)) {
      if (actor) hud.denied(actor);
      return false;
    }
    this.setPlaced(piece.id, true);
    const dim = this.dimension();
    if (dim && piece.kind !== "tent") Sound.at(dim, this.frame.point(piece.center), piece.sound);
    this.afterChange(before, actor);
    return true;
  }
  // Removes a placed piece (and whatever comes off with it), returns the material, re-evaluates the step.
  // Removing the stake cancels the whole build.
  remove(piece, actor) {
    const before = this.progress();
    if (piece === this.layout.stake) {
      this.cancel(actor);
      return;
    }
    for (const p of piece.removedWith(this)) {
      p.erase(this);
      this.setPlaced(p.id, false);
      p.dropReturns(this);
    }
    const dim = this.dimension();
    if (dim) Sound.at(dim, this.frame.point(piece.center), Sounds.PLACE_WOOD);
    if (actor) Text.send(actor, Text.t(piece.kind === "tent" ? Keys.MSG_TENT_REMOVED : Keys.MSG_PIECE_REMOVED, Text.t(Keys.PIECE(piece.kind))));
    this.afterChange(before, actor);
  }
  // The stake comes out: the plan goes back to the ground and the build is forgotten
  cancel(actor) {
    const stake = this.layout.stake;
    stake.erase(this);
    const dim = this.dimension();
    if (dim) {
      spawnItemAt(dim, Items.PLAN, 1, this.frame.point(stake.center));
      Sound.at(dim, this.frame.point(stake.center), Sounds.PLACE_WOOD);
    }
    store.remove(this.id);
    if (actor) Text.send(actor, Text.t(Keys.MSG_PLAN_RETURNED));
  }
  // Debug: erase every placed piece from the world and forget the build. Also sweeps any addon block left in
  // the build's cells and the tent entity, so a build that lost track of its pieces still comes out clean.
  destroy() {
    for (const p of [...this.layout.pieces].reverse()) if (this.isPlaced(p.id)) p.erase(this);
    this.layout.tent.erase(this);
    const dim = this.dimension();
    if (dim) {
      for (const p of this.layout.pieces) {
        for (const c of p.cells) {
          const block = Safe.block(dim, this.frame.cell(c));
          if (block && block.typeId.startsWith("scoutcamp:")) Safe.guarded("destroy.sweep", () => block.setType("minecraft:air"));
        }
      }
    }
    store.remove(this.id);
  }
  // Compares the saved state with the world (spec section 12). Holes and ladders are counted from the world,
  // other missing pieces are given up as lost. Unreadable cells leave the build untouched.
  syncWithWorld(actor) {
    const before = this.progress();
    let changed = false;
    for (const piece of this.layout.pieces) {
      if (piece === this.layout.stake && this.data.complete) continue;
      const intact = piece.isIntact(this);
      if (intact === void 0) continue;
      if (piece.countedFromWorld) {
        if (this.setPlaced(piece.id, intact)) changed = true;
      } else if (!intact && this.isPlaced(piece.id)) {
        if (piece === this.layout.stake) {
          if (piece.canPlace(this) === "ok" && piece.write(this)) continue;
        }
        if (piece === this.layout.tent) piece.erase(this);
        this.setPlaced(piece.id, false);
        changed = true;
      }
    }
    if (this.placedSet.size === 0 || !this.isPlaced(this.layout.stake.id) && !this.data.complete) {
      const dim = this.dimension();
      if (dim) spawnItemAt(dim, Items.PLAN, 1, this.frame.point(this.layout.stake.center));
      store.remove(this.id);
      return true;
    }
    if (changed) {
      const after = this.progress();
      if (actor && after.step === before.step && after.done > before.done) {
        const sample = this.layout.ofStep(after.step)[0];
        const dim = this.dimension();
        if (sample && dim) Sound.at(dim, actor.location, sample.sound);
      }
      this.afterChange(before, actor);
    }
    return changed;
  }
  // Debug "skip": every pending piece of the current step goes in, no materials needed
  forceStep(operator) {
    const before = this.progress();
    if (before.step > STEP_COUNT) return 0;
    let n = 0;
    for (const piece of this.pendingPieces(before.step)) {
      if (piece.force(this)) {
        this.setPlaced(piece.id, true);
        n++;
      }
    }
    this.afterChange(before, operator);
    return n;
  }
  // Shared epilogue after any change: keep the complete flag honest, persist, tell the players
  afterChange(before, actor) {
    const after = this.progress();
    const complete = after.step > STEP_COUNT;
    const justFinished = complete && !this.data.complete;
    this.data.complete = complete;
    store.save(this);
    if (justFinished) hud.announceFinished(this, actor);
    else hud.announceChange(this, before, actor);
  }
};
function parseBuild(raw) {
  if (!Safe.isRecord(raw)) return void 0;
  const { id, dimension, origin, facing, owner, placed, complete, tentEntity } = raw;
  if (typeof id !== "string" || typeof dimension !== "string" || typeof owner !== "string") return void 0;
  if (!Safe.isRecord(origin) || !Safe.isInt(origin.x) || !Safe.isInt(origin.y) || !Safe.isInt(origin.z)) return void 0;
  if (!isFacing(facing)) return void 0;
  if (!Safe.isStringArray(placed)) return void 0;
  if (typeof complete !== "boolean") return void 0;
  if (tentEntity !== void 0 && typeof tentEntity !== "string") return void 0;
  const data = {
    id,
    dimension,
    origin: { x: origin.x, y: origin.y, z: origin.z },
    facing,
    owner,
    placed: placed.filter((p) => layout.byId(p) !== void 0),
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
    const idsRaw = Safe.worldProperty(Props.BUILD_IDS);
    const ids = typeof idsRaw === "string" ? Safe.json(idsRaw) : void 0;
    if (!Safe.isStringArray(ids)) {
      if (idsRaw !== void 0) console.warn("[scoutcamp] build list is corrupt; starting empty");
      return;
    }
    for (const id of ids) {
      const raw = Safe.worldProperty(Props.BUILD_PREFIX + id);
      const data = typeof raw === "string" ? parseBuild(Safe.json(raw)) : void 0;
      if (!data) {
        console.warn(`[scoutcamp] build ${id} is corrupt; discarded`);
        Safe.setWorldProperty(Props.BUILD_PREFIX + id, void 0);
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
  // Creates and persists a new build at a frame, owned by a player
  create(dimensionId, frame, ownerId) {
    const raw = Safe.worldProperty(Props.NEXT_ID);
    const n = Safe.isInt(raw) ? raw : 1;
    Safe.setWorldProperty(Props.NEXT_ID, n + 1);
    const build = new Build({ id: `b${n}`, dimension: dimensionId, origin: frame.origin, facing: frame.facing, owner: ownerId, placed: [], complete: false });
    this.index(build);
    this.save(build);
    this.saveIds();
    return build;
  }
  remove(id) {
    const build = this.builds.get(id);
    if (!build) return;
    this.unindex(build);
    Safe.setWorldProperty(Props.BUILD_PREFIX + id, void 0);
    this.saveIds();
  }
  save(build) {
    if (!this.builds.has(build.id)) return;
    Safe.setWorldProperty(Props.BUILD_PREFIX + build.id, build.toJSON());
  }
  // Builds whose pieces occupy a world cell
  buildsAt(dimensionId, cell) {
    const ids = this.cellIndex.get(Vec.key(dimensionId, cell));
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
    for (const p of build.layout.pieces) {
      for (const c of p.cells) {
        const key = Vec.key(build.dimensionId, build.frame.cell(c));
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
    for (const p of build.layout.pieces) {
      for (const c of p.cells) {
        const key = Vec.key(build.dimensionId, build.frame.cell(c));
        const set = this.cellIndex.get(key);
        if (!set) continue;
        set.delete(build.id);
        if (set.size === 0) this.cellIndex.delete(key);
      }
    }
  }
  saveIds() {
    Safe.setWorldProperty(Props.BUILD_IDS, JSON.stringify([...this.builds.keys()]));
  }
};
var store = new Store();

// src/systems/hud.ts
var MAX_PARTICLES_PER_BOX = 160;
var DONE_BAR_TICKS = 1200;
var Hud = class {
  completedAt = /* @__PURE__ */ new Map();
  start() {
    system3.runInterval(() => Safe.guarded("hud.bar", () => this.updateBars()), Config.HUD_INTERVAL_TICKS);
    system3.runInterval(() => Safe.guarded("hud.marks", () => this.drawMarks()), Config.MARKS_INTERVAL_TICKS);
  }
  // ---- feedback ----
  denied(player) {
    Sound.to(player, Sounds.DENIED);
  }
  // Action bar text for a build's progress
  barFor(progress) {
    if (progress.step > STEP_COUNT) return Text.t(Keys.BAR_DONE);
    if (progress.step === 1 || progress.step === STEP_COUNT) return Text.t(Keys.BAR_STEP(progress.step));
    return Text.t(Keys.BAR_STEP(progress.step), String(progress.done));
  }
  // Called after any change of a build: step completed → sound + title for everyone near; otherwise a short
  // progress line for the player who acted
  announceChange(build, before, actor) {
    const after = build.progress();
    if (after.step > before.step && after.step <= STEP_COUNT) {
      const dim = build.dimension();
      if (dim) Sound.at(dim, build.frame.platformCenter(1), Sounds.STEP_DONE);
      const done = Text.t(Keys.TITLE_STEP_DONE, Text.t(Keys.STEP_NAME(before.step)));
      const next = Text.t(Keys.TITLE_NEXT, Text.t(Keys.STEP_NAME(after.step)));
      for (const p of this.playersNear(build, Config.HUD_RANGE)) Text.title(p, done, next);
    } else if (actor && after.step === before.step && after.done !== before.done && after.step <= STEP_COUNT) {
      Text.send(actor, Text.t(Keys.MSG_PROGRESS, Text.t(Keys.STEP_NAME(after.step)), Text.counter(after.done, after.total)));
    }
  }
  // The tent went up: fanfare, particles, final title
  announceFinished(build, actor) {
    this.completedAt.set(build.id, system3.currentTick);
    const dim = build.dimension();
    const c = build.frame.platformCenter(FLOOR_HEIGHT + 1);
    if (dim) {
      Sound.at(dim, c, Sounds.TENT_DONE);
      for (let i = 0; i < 24; i++) {
        try {
          dim.spawnParticle("minecraft:villager_happy", { x: c.x + (Math.random() - 0.5) * 4, y: c.y + Math.random() * 2.5, z: c.z + (Math.random() - 0.5) * 4 });
        } catch {
          break;
        }
      }
    }
    for (const p of this.playersNear(build, Config.MARKS_RANGE)) Text.title(p, Text.t(Keys.TITLE_FINISHED), Text.t(Keys.TITLE_FINISHED_SUB));
    if (actor) Text.send(actor, Text.t(Keys.BAR_DONE));
  }
  playersNear(build, range2) {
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
  // ---- particles ----
  // Outline of an axis-aligned box drawn with particles only this player sees
  drawBox(player, box, particle) {
    const { min, max } = box;
    const step = Config.OUTLINE_STEP;
    const xs = this.axisPoints(min.x, max.x, step);
    const ys = this.axisPoints(min.y, max.y, step);
    const zs = this.axisPoints(min.z, max.z, step);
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
  axisPoints(a, b, step) {
    const out = [];
    const n = Math.max(1, Math.round((b - a) / step));
    for (let i = 0; i <= n; i++) out.push(a + (b - a) * i / n);
    return out;
  }
  // ---- intervals ----
  updateBars() {
    for (const player of world3.getAllPlayers()) {
      if (!player.isValid) continue;
      if (Safe.mainhand(player)?.typeId === Items.PLAN) continue;
      const build = store.nearest(player.dimension.id, player.location, Config.HUD_RANGE, true);
      if (build) {
        Text.actionBar(player, this.barFor(build.progress()));
        continue;
      }
      const done = store.nearest(player.dimension.id, player.location, Config.HUD_RANGE, false);
      if (done && done.data.complete) {
        const when = this.completedAt.get(done.id);
        if (when !== void 0 && system3.currentTick - when < DONE_BAR_TICKS) Text.actionBar(player, Text.t(Keys.BAR_DONE));
      }
    }
  }
  drawMarks() {
    for (const build of store.all()) {
      if (build.data.complete) continue;
      const players = this.playersNear(build, Config.MARKS_RANGE);
      if (players.length === 0) continue;
      const progress = build.progress();
      if (progress.step > STEP_COUNT) continue;
      const boxes = [];
      for (const piece of build.pendingPieces(progress.step)) {
        const local = piece.outline();
        if (local) boxes.push(build.frame.worldBox(local));
      }
      if (progress.step === STEP_COUNT) {
        boxes.push(build.frame.worldBox({ uMin: 0, uMax: 4, vMin: 0, vMax: 4, yMin: FLOOR_HEIGHT, yMax: FLOOR_HEIGHT }));
      }
      for (const player of players) for (const box of boxes) this.drawBox(player, box, Particles.WHITE);
    }
  }
};
var hud = new Hud();

// src/systems/breaking.ts
var Breaking = class {
  start() {
    world4.beforeEvents.playerBreakBlock.subscribe((ev) => {
      Safe.guarded("breaking.before", () => {
        if (this.onBreak(ev.block, ev.player)) ev.cancel = true;
      });
    });
  }
  // Returns true when the break was taken over by the script (and vanilla must be cancelled)
  onBreak(block, player) {
    const cell = Vec.floor(block.location);
    for (const build of store.buildsAt(block.dimension.id, cell)) {
      const here = build.piecesAt(cell).filter((p) => build.isPlaced(p.id) && p.kind !== "nail");
      if (here.length === 0) continue;
      const piece = this.pieceToRemove(build, here, player);
      if (!piece) continue;
      const highest = build.highestEffectiveStep();
      const playerId = player.id;
      if (piece.effectiveStep < highest.step) {
        Safe.defer("breaking.deny", () => {
          const p = Safe.player(playerId);
          if (!p) return;
          Text.send(p, Text.t(Keys.MSG_REMOVE_FIRST, Text.t(Keys.PIECE(highest.kind))));
          hud.denied(p);
        });
      } else {
        Safe.defer("breaking.remove", () => {
          const current = store.get(build.id);
          if (current && current.isPlaced(piece.id)) current.remove(piece, Safe.player(playerId));
        });
      }
      return true;
    }
    return false;
  }
  // The piece the player is taking off that cell: the highest step there; between two boards, the half under the aim
  pieceToRemove(build, here, player) {
    const top = Math.max(...here.map((p) => p.effectiveStep));
    const candidates = here.filter((p) => p.effectiveStep === top);
    const boards = candidates.filter((p) => p instanceof BoardPiece);
    if (boards.length > 1) return this.boardUnderAim(build, boards, player);
    return candidates[0];
  }
  boardUnderAim(build, boards, player) {
    try {
      const hit = player.getBlockFromViewDirection({ maxDistance: 8 });
      if (hit) {
        const local = build.frame.localOf({ x: hit.block.x + hit.faceLocation.x, y: hit.block.y + hit.faceLocation.y, z: hit.block.z + hit.faceLocation.z });
        const wanted = local.v - Math.floor(local.v) < 0.5 ? "a" : "b";
        const match = boards.find((b) => b.half === wanted);
        if (match) return match;
      }
    } catch {
    }
    return boards[boards.length - 1];
  }
};
var breaking = new Breaking();

// src/systems/builder.ts
import { system as system5, world as world6 } from "@minecraft/server";

// src/util/inventory.ts
var Inventory = class _Inventory {
  static count(player, itemId) {
    const container = Safe.inventory(player);
    return container ? _Inventory.countIn(container, itemId) : 0;
  }
  static countIn(container, itemId) {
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
  // Takes `amount` of an item from anywhere in the inventory; false (and nothing taken) when there is not enough
  static remove(player, itemId, amount) {
    const container = Safe.inventory(player);
    if (!container || _Inventory.countIn(container, itemId) < amount) return false;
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
  // Decrements the held stack by one if it is the expected item
  static consumeHeld(player, itemId) {
    const held = Safe.mainhand(player);
    if (!held || held.typeId !== itemId) return false;
    if (held.amount > 1) {
      held.amount -= 1;
      return Safe.setMainhand(player, held);
    }
    return Safe.setMainhand(player, void 0);
  }
  // One use of the hammer in hand; it breaks when its durability runs out
  static wearHammer(player) {
    const held = Safe.mainhand(player);
    if (!held || held.typeId !== Items.HAMMER) return;
    try {
      const dur = held.getComponent("minecraft:durability");
      if (!dur) return;
      if (dur.damage + 1 >= dur.maxDurability) {
        Safe.setMainhand(player, void 0);
        Sound.to(player, Sounds.TOOL_BREAK);
      } else {
        dur.damage += 1;
        Safe.setMainhand(player, held);
      }
    } catch {
    }
  }
};

// src/systems/preview.ts
import { system as system4, world as world5, LiquidType as LiquidType2 } from "@minecraft/server";
var SiteValidator = class _SiteValidator {
  static REASON_ORDER = ["quota", "height", "unreadable", "uneven", "undiggable", "blocked", "overlap"];
  static DIGGABLE_TAGS = ["dirt", "sand", "gravel", "grass"];
  static DIGGABLE_TYPES = /* @__PURE__ */ new Set([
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
  // Full validation. Cheap checks first; every bad cell is collected for the red outlines.
  validate(frame, dimension, player) {
    const reasons = /* @__PURE__ */ new Set();
    const badCells = [];
    if (player && store.unfinishedOf(player.id)) reasons.add("quota");
    const box = frame.volumeBox();
    if (!Safe.inHeightRange(dimension, box.min.y) || !Safe.inHeightRange(dimension, box.max.y)) return { ok: false, reason: "height", badCells };
    const cells = /* @__PURE__ */ new Map();
    for (let u = VOLUME.uMin; u <= VOLUME.uMax; u++) {
      for (let v = VOLUME.vMin; v <= VOLUME.vMax; v++) {
        for (let y = VOLUME.yMin; y <= VOLUME.yMax; y++) {
          const b = Safe.block(dimension, frame.cell({ u, v, y }));
          if (b) cells.set(`${u}|${v}|${y}`, b);
          else reasons.add("unreadable");
        }
      }
    }
    const at = (c) => cells.get(`${c.u}|${c.v}|${c.y}`);
    const groundCells = [];
    for (let u = FOOTPRINT.uMin; u <= FOOTPRINT.uMax; u++) for (let v = FOOTPRINT.vMin; v <= FOOTPRINT.vMax; v++) groundCells.push({ u, v, y: -1 });
    groundCells.push({ u: STAKE_CELL.u, v: STAKE_CELL.v, y: -1 }, { u: LADDER_U, v: LADDER_V, y: -1 });
    for (const c of groundCells) {
      const b = at(c);
      if (b && !this.isSolidGround(b)) {
        reasons.add("uneven");
        badCells.push(frame.cell(c));
      }
    }
    for (const corner of CORNERS) {
      const c = { u: corner.u, v: corner.v, y: -1 };
      const b = at(c);
      if (b && this.isSolidGround(b) && !this.isDiggable(b)) {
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
      if (other.dimensionId === dimension.id && boxesOverlap(box, other.frame.volumeBox())) {
        reasons.add("overlap");
        break;
      }
    }
    const reason = _SiteValidator.REASON_ORDER.find((r) => reasons.has(r));
    return reason ? { ok: false, reason, badCells } : { ok: true, badCells };
  }
  isSolidGround(block) {
    try {
      if (block.isAir || block.isLiquid) return false;
      return !block.canBeDestroyedByLiquidSpread(LiquidType2.Water);
    } catch {
      return false;
    }
  }
  isDiggable(block) {
    try {
      if (block.typeId === "minecraft:bedrock" || block.typeId.startsWith("scoutcamp:")) return false;
      if (_SiteValidator.DIGGABLE_TYPES.has(block.typeId)) return true;
      return _SiteValidator.DIGGABLE_TAGS.some((tag) => block.hasTag(tag));
    } catch {
      return false;
    }
  }
};
var Preview = class {
  validator = new SiteValidator();
  start() {
    system4.runInterval(() => Safe.guarded("preview.tick", () => this.tick()), Config.PREVIEW_INTERVAL_TICKS);
  }
  // Where the stake would go for what the player is looking at: the air block above the targeted block
  candidateFrame(player) {
    try {
      const hit = player.getBlockFromViewDirection({ maxDistance: Config.PREVIEW_RAY_MAX_DISTANCE, includeLiquidBlocks: false, includePassableBlocks: false });
      if (!hit) return void 0;
      const b = hit.block.location;
      return new Frame({ x: Math.floor(b.x), y: Math.floor(b.y) + 1, z: Math.floor(b.z) }, facingFromYaw(player.getRotation().y));
    } catch {
      return void 0;
    }
  }
  // The player used the plan: validate again from scratch and stake if the site is good
  tryStake(player) {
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
  refuse(player, reason) {
    Text.send(player, Text.t(Keys.BAR_PREVIEW_BAD, Text.t(Keys.REASON(reason))));
    hud.denied(player);
  }
  tick() {
    for (const player of world5.getAllPlayers()) {
      if (player.isValid && Safe.mainhand(player)?.typeId === Items.PLAN) this.showFor(player);
    }
  }
  showFor(player) {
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
};
var preview = new Preview();

// src/systems/builder.ts
var USE_RANGE_TO_BUILD = 14;
var Builder = class {
  lastUseTick = /* @__PURE__ */ new Map();
  start() {
    world6.afterEvents.itemUse.subscribe((ev) => {
      Safe.guarded("builder.itemUse", () => {
        if (ev.source.isValid) this.handleUse(ev.source, ev.itemStack);
      });
    });
    world6.afterEvents.playerInteractWithBlock.subscribe((ev) => {
      Safe.guarded("builder.interactBlock", () => {
        if (!ev.player.isValid) return;
        const item = ev.beforeItemStack;
        if (item) this.handleUse(ev.player, item);
        else if (ev.block.typeId === Blocks.STAKE) this.showStatus(ev.player, ev.block);
      });
    });
    if (Config.LADDER_PLAN_B) this.subscribeLadderPlanB();
    world6.afterEvents.playerBreakBlock.subscribe((ev) => Safe.guarded("builder.afterBreak", () => this.syncAt(ev.block, ev.player)));
    world6.afterEvents.playerPlaceBlock.subscribe((ev) => Safe.guarded("builder.afterPlace", () => this.syncAt(ev.block, ev.player)));
    system5.runInterval(() => Safe.guarded("builder.audit", () => this.audit()), Config.AUDIT_INTERVAL_TICKS);
  }
  // Plan B (spec section 11): the script places the ladder when the item is used near a marked cell
  subscribeLadderPlanB() {
    world6.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
      Safe.guarded("builder.ladderPlanB", () => {
        if (ev.itemStack?.typeId !== Items.LADDER) return;
        const build = this.nearestBuild(ev.player);
        if (!build || build.currentStep() !== 7) return;
        const piece = this.pickByAim(ev.player, build, build.pendingPieces(7));
        if (!piece) return;
        ev.cancel = true;
        const id = ev.player.id;
        Safe.defer("builder.ladderPlanB.place", () => {
          const p = world6.getAllPlayers().find((x) => x.id === id && x.isValid);
          if (p) this.placeWithMaterials(build, piece, p);
        });
      });
    });
  }
  syncAt(block, player) {
    for (const build of store.buildsAt(block.dimension.id, block.location)) {
      system5.run(() => Safe.guarded("builder.sync", () => void build.syncWithWorld(player.isValid ? player : void 0)));
    }
  }
  audit() {
    for (const build of store.all()) {
      if (hud.playersNear(build, Config.MARKS_RANGE * 2).length === 0) continue;
      build.syncWithWorld();
    }
  }
  nearestBuild(player) {
    return store.nearest(player.dimension.id, player.location, USE_RANGE_TO_BUILD, true);
  }
  // Both itemUse (air) and playerInteractWithBlock (block) can fire for one click: handle the first only
  handleUse(player, item) {
    if (!item.typeId.startsWith("scoutcamp:")) return;
    const tick = system5.currentTick;
    if (this.lastUseTick.get(player.id) === tick) return;
    this.lastUseTick.set(player.id, tick);
    if (item.typeId === Items.PLAN) {
      preview.tryStake(player);
      return;
    }
    const build = this.nearestBuild(player);
    if (!build) return this.refuse(player, Text.t(Keys.MSG_NO_BUILD_NEAR));
    const step = build.currentStep();
    if (step > STEP_COUNT) return;
    if (STEP_ITEM[step] !== item.typeId) return this.refuse(player, Text.t(Keys.MSG_WRONG_STEP, Text.t(Keys.STEP_NAME(step))));
    if (step === 9 && Inventory.count(player, Items.NAIL) < Config.NAILS_PER_BOARD) return this.refuse(player, Text.t(Keys.MSG_NEED_NAILS));
    const candidates = build.pendingPieces(step).filter((p) => !(p instanceof NailPiece) || build.isPlaced(p.boardId));
    const piece = step === STEP_COUNT ? candidates[0] : this.pickByAim(player, build, candidates);
    if (!piece) return this.refuse(player, Text.t(Keys.MSG_TOO_FAR));
    this.placeWithMaterials(build, piece, player);
  }
  refuse(player, why) {
    Text.send(player, why);
    hud.denied(player);
  }
  // Places the piece and takes the materials from the player
  placeWithMaterials(build, piece, player) {
    if (!build.place(piece, player)) return;
    switch (piece.consumes) {
      case void 0:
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
        maxD = Math.min(maxD, Vec.distance(head, hp) + 0.75);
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
  showStatus(player, stakeBlock) {
    const build = store.buildsAt(stakeBlock.dimension.id, stakeBlock.location)[0];
    if (!build) return;
    const p = build.progress();
    if (p.step > STEP_COUNT) {
      Text.send(player, Text.t(Keys.BAR_DONE));
      return;
    }
    Text.send(player, Text.t(Keys.MSG_STATUS, String(p.step), Text.t(Keys.STEP_NAME(p.step)), Text.counter(p.done, p.total)));
    const need = STEP_ITEM[p.step];
    if (!need) return;
    Text.send(player, Text.t(Keys.MSG_STATUS_NEED, Text.itemName(need), Text.recipeOf(need)));
    if (p.step === 9 && Safe.inventory(player)) Text.send(player, Text.t(Keys.MSG_STATUS_NEED, Text.itemName(Items.NAIL), Text.recipeOf(Items.NAIL)));
  }
};
var builder = new Builder();

// src/systems/debug.ts
import { ItemStack as ItemStack3, PlayerPermissionLevel, system as system6 } from "@minecraft/server";
var NEAR = 32;
var Debug = class {
  start() {
    system6.afterEvents.scriptEventReceive.subscribe(
      (ev) => {
        Safe.guarded("debug.command", () => {
          const source = ev.sourceEntity;
          if (!source || source.typeId !== "minecraft:player") {
            console.warn("[scoutcamp] scriptevent needs a player source");
            return;
          }
          const player = source;
          if (!player.isValid) return;
          if (player.playerPermissionLevel < PlayerPermissionLevel.Operator) {
            Text.send(player, Text.t(Keys.DEBUG_NO_PERMISSION));
            return;
          }
          this.run(ev.id, player);
        });
      },
      { namespaces: ["scoutcamp"] }
    );
  }
  run(command, player) {
    switch (command) {
      case ScriptEvents.KIT:
        return this.kit(player);
      case ScriptEvents.PLAN:
        this.give(player, Items.PLAN, 1);
        return Text.send(player, Text.t(Keys.DEBUG_PLAN));
      case ScriptEvents.SKIP: {
        const build = store.nearest(player.dimension.id, player.location, NEAR, true);
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        build.forceStep(player);
        return Text.send(player, Text.t(Keys.DEBUG_SKIPPED));
      }
      case ScriptEvents.RESET: {
        const build = this.nearestBuild(player);
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        build.destroy();
        return Text.send(player, Text.t(Keys.DEBUG_RESET));
      }
      case ScriptEvents.STATUS: {
        const build = this.nearestBuild(player);
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        const p = build.progress();
        return Text.send(player, Text.t(Keys.DEBUG_STATUS, `step ${p.step} (${p.done}/${p.total}) ${build.toJSON()}`));
      }
      default:
        return;
    }
  }
  nearestBuild(player) {
    return store.nearest(player.dimension.id, player.location, NEAR, false);
  }
  give(player, itemId, amount) {
    const inv = Safe.inventory(player);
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
  // The plan and every material of one small tent; the long logs lie on the ground around the player
  kit(player) {
    this.give(player, Items.PLAN, 1);
    this.give(player, Items.JOIST, 3);
    this.give(player, Items.BOARD, 8);
    this.give(player, Items.ROPE, 4);
    this.give(player, Items.NAIL, 24);
    this.give(player, Items.HAMMER, 1);
    this.give(player, Items.LADDER, 3);
    this.give(player, Items.ROLLED_TENT, 1);
    this.give(player, "minecraft:iron_shovel", 1);
    const base = player.location;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      carry.spawnGroundLog(player.dimension, { x: base.x + Math.cos(a) * 2.5, y: base.y + 0.5, z: base.z + Math.sin(a) * 2.5 }, a * 180 / Math.PI);
    }
    Text.send(player, Text.t(Keys.DEBUG_KIT));
  }
};
var debug = new Debug();

// src/systems/tent.ts
import { world as world7 } from "@minecraft/server";
var Tent = class {
  start() {
    world7.afterEvents.entityHitEntity.subscribe((ev) => {
      Safe.guarded("tent.hit", () => {
        const hit = ev.hitEntity;
        if (!hit.isValid || hit.typeId !== Entities.TENT) return;
        const attacker = ev.damagingEntity;
        const actor = attacker.typeId === "minecraft:player" ? attacker : void 0;
        const build = store.all().find((b) => b.data.tentEntity === hit.id);
        if (!build) {
          hit.remove();
          return;
        }
        build.remove(build.layout.tent, actor);
      });
    });
  }
};
var tent = new Tent();

// src/main.ts
var ScoutcampAddon = class {
  started = false;
  // Wires every module to the world once it is loaded, and hands the plan to first-time players
  start() {
    world8.afterEvents.worldLoad.subscribe(() => this.startModules());
    world8.afterEvents.playerSpawn.subscribe((ev) => {
      if (ev.initialSpawn) this.welcome(ev.player.id);
    });
  }
  startModules() {
    if (this.started) return;
    this.started = true;
    Safe.guarded("store.load", () => store.load());
    for (const [name, module] of Object.entries({ carry, builder, preview, hud, breaking, tent, debug })) {
      Safe.guarded(`${name}.start`, () => module.start());
    }
    console.log("[scoutcamp] started");
  }
  // First visit: one plan and the welcome message (spec section 12)
  welcome(playerId) {
    system7.runTimeout(() => {
      Safe.guarded("welcome", () => {
        const player = Safe.player(playerId);
        if (!player || player.getDynamicProperty(Props.PLAYER_GOT_PLAN) === true) return;
        const inv = Safe.inventory(player);
        if (!inv) return;
        const rest = inv.addItem(new ItemStack4(Items.PLAN, 1));
        if (rest) player.dimension.spawnItem(rest, player.location);
        player.setDynamicProperty(Props.PLAYER_GOT_PLAN, true);
        Text.send(player, Text.t(Keys.MSG_WELCOME));
      });
    }, 40);
  }
};
new ScoutcampAddon().start();
export {
  ScoutcampAddon
};
