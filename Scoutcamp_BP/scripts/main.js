// src/main.ts
import { ItemStack as ItemStack5, system as system7, world as world10 } from "@minecraft/server";

// src/helpers/safe.ts
import { world, system, EquipmentSlot, ItemStack } from "@minecraft/server";
var Safe = class _Safe {
  // Runs fn and logs instead of throwing. Wraps every event handler and interval body.
  static guarded(label, fn) {
    try {
      fn();
    } catch (e) {
      console.warn(`[scoutcamp] ${label}: ${String(e)}`);
    }
  }
  // Defers a world change out of a read-only "before" event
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
      return y >= dimension.heightRange.min && y < dimension.heightRange.max;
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
  static player(id) {
    try {
      return world.getAllPlayers().find((p) => p.id === id && p.isValid);
    } catch {
      return void 0;
    }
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
  static spawnItem(dimension, itemId, amount, at) {
    try {
      dimension.spawnItem(new ItemStack(itemId, amount), at);
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] spawnItem ${itemId}: ${String(e)}`);
      return false;
    }
  }
  static playerProperty(player, key) {
    try {
      return player.getDynamicProperty(key);
    } catch {
      return void 0;
    }
  }
  static setPlayerProperty(player, key, value) {
    try {
      player.setDynamicProperty(key, value);
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] player property ${key}: ${String(e)}`);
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
  TENT_PLAN: "scoutcamp:tent_plan",
  LONG_LOG: "scoutcamp:long_log",
  JOIST: "scoutcamp:joist",
  BOARD: "scoutcamp:board",
  ROPE: "scoutcamp:rope",
  NAIL: "scoutcamp:nail",
  HAMMER: "scoutcamp:hammer",
  ROLLED_TENT: "scoutcamp:rolled_tent",
  BIG_TENT_PLAN: "scoutcamp:big_tent_plan",
  ROLLED_BIG_TENT: "scoutcamp:rolled_big_tent",
  GOLDEN_BOOK: "scoutcamp:golden_book",
  LADDER: "minecraft:ladder"
};
var Entities = class _Entities {
  static GROUND_LOG = "scoutcamp:ground_log";
  static TENT = "scoutcamp:tent";
  static BIG_TENT = "scoutcamp:big_tent";
  static isTent(typeId) {
    return typeId === _Entities.TENT || typeId === _Entities.BIG_TENT;
  }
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
  PLAYER_CARRY_SLOT: "scoutcamp:carry_slot",
  PLAYER_BOOK: "scoutcamp:book"
  // JSON: constructions finished per layout and unlocked layouts
};
var ScriptEvents = {
  KIT: "scoutcamp:kit",
  PLAN: "scoutcamp:plan",
  SKIP: "scoutcamp:skip",
  RESET: "scoutcamp:reset",
  STATUS: "scoutcamp:status"
};

// src/helpers/text.ts
var Keys = {
  // Action bar. Step texts belong to a construction: scoutcamp.<layout>.bar.step<N> (%s = count on counted steps)
  BAR_PREVIEW_OK: "scoutcamp.bar.preview_ok",
  BAR_PREVIEW_BAD: "scoutcamp.bar.preview_bad",
  // %s reason
  BAR_STEP: (layoutId, step) => `scoutcamp.${layoutId}.bar.step${step}`,
  BAR_DONE: (layoutId) => `scoutcamp.${layoutId}.bar.done`,
  // Step names: scoutcamp.<layout>.step.<N>
  STEP_NAME: (layoutId, step) => `scoutcamp.${layoutId}.step.${step}`,
  // Titles
  TITLE_STEP_DONE: "scoutcamp.title.step_done",
  // %s step name
  TITLE_NEXT: "scoutcamp.title.next",
  // %s next step name
  TITLE_FINISHED: (layoutId) => `scoutcamp.${layoutId}.title.finished`,
  TITLE_FINISHED_SUB: (layoutId) => `scoutcamp.${layoutId}.title.finished_sub`,
  // Construction names (Golden Book, unlock message)
  LAYOUT_NAME: (layoutId) => `scoutcamp.${layoutId}.name`,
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
  // %1$s "step/steps", %2$s step name, %3$s "x/y"
  MSG_STATUS_NEED: "scoutcamp.msg.status_need",
  // %1$s material, %2$s recipe
  MSG_PLAN_RETURNED: "scoutcamp.msg.plan_returned",
  MSG_LOG_TAKEN: "scoutcamp.msg.log_taken",
  MSG_LOG_DROPPED: "scoutcamp.msg.log_dropped",
  MSG_TENT_REMOVED: "scoutcamp.msg.tent_removed",
  MSG_PIECE_REMOVED: "scoutcamp.msg.piece_removed",
  // %s piece name
  MSG_CANNOT_PLACE_HERE: "scoutcamp.msg.cannot_place_here",
  MSG_PIECE_LOST: "scoutcamp.msg.piece_lost",
  // %s piece name
  MSG_UNLOCKED: "scoutcamp.msg.unlocked",
  // %s construction name
  // Golden Book (forms)
  BOOK_TITLE: "scoutcamp.book.title",
  BOOK_INTRO: "scoutcamp.book.intro",
  BOOK_PROGRESS: "scoutcamp.book.progress",
  // %1$s construction name, %2$s times finished
  BOOK_LOCKED: "scoutcamp.book.locked",
  // %1$s construction name, %2$s the one to finish first
  BOOK_CURRENT: "scoutcamp.book.current",
  // %1$s construction name, %2$s "step/steps", %3$s step name
  BOOK_HOW_TO: "scoutcamp.book.how_to",
  // %s construction name (button)
  BOOK_STEP: "scoutcamp.book.step",
  // %1$s number, %2$s step name, %3$s item name
  BOOK_STEP_WORLD: "scoutcamp.book.step_world",
  // %1$s number, %2$s step name (no item)
  BOOK_MATERIALS: "scoutcamp.book.materials",
  // header
  BOOK_MATERIAL: "scoutcamp.book.material",
  // %1$s amount, %2$s item name, %3$s recipe
  BOOK_BACK: "scoutcamp.book.back",
  BOOK_CLOSE: "scoutcamp.book.close",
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
  // Several messages one under the other
  static lines(...parts) {
    return { rawtext: parts.flatMap((p, i) => i === 0 ? [p] : [{ text: "\n" }, p]) };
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

// src/world/frame.ts
var Frame = class _Frame {
  constructor(origin, facing, dims) {
    this.origin = origin;
    this.facing = facing;
    this.dims = dims;
  }
  static AXES = {
    north: { forward: { x: 0, z: -1 }, right: { x: 1, z: 0 } },
    east: { forward: { x: 1, z: 0 }, right: { x: 0, z: 1 } },
    south: { forward: { x: 0, z: 1 }, right: { x: -1, z: 0 } },
    west: { forward: { x: -1, z: 0 }, right: { x: 0, z: -1 } }
  };
  // Bedrock yaw: 0 = south (+z), 90 = west (-x), ±180 = north (-z), -90 = east (+x)
  static facingFromYaw(yaw) {
    const a = (yaw % 360 + 540) % 360 - 180;
    if (a >= -45 && a < 45) return "south";
    if (a >= 45 && a < 135) return "west";
    if (a >= -135 && a < -45) return "east";
    return "north";
  }
  static yawOf(f) {
    return { south: 0, west: 90, north: 180, east: -90 }[f];
  }
  static isFacing(v) {
    return v === "north" || v === "east" || v === "south" || v === "west";
  }
  // Integer world cell for an integer local cell
  cell(c) {
    const a = _Frame.AXES[this.facing];
    const du = c.u - this.dims.stake.u;
    const dv = c.v - this.dims.stake.v;
    return { x: this.origin.x + du * a.right.x + dv * a.forward.x, y: this.origin.y + c.y, z: this.origin.z + du * a.right.z + dv * a.forward.z };
  }
  // Fractional world point for a fractional local point. Along an axis that runs negative in the world the
  // fraction inside the cell flips, which is the same as adding 1.
  point(p) {
    const a = _Frame.AXES[this.facing];
    const du = p.u - this.dims.stake.u;
    const dv = p.v - this.dims.stake.v;
    const sx = a.right.x + a.forward.x;
    const sz = a.right.z + a.forward.z;
    return {
      x: this.origin.x + a.right.x * du + a.forward.x * dv + (sx < 0 ? 1 : 0),
      y: this.origin.y + p.y,
      z: this.origin.z + a.right.z * du + a.forward.z * dv + (sz < 0 ? 1 : 0)
    };
  }
  // Fractional local coordinates of a world point (inverse of point)
  localOf(w) {
    const a = _Frame.AXES[this.facing];
    const sx = a.right.x + a.forward.x;
    const sz = a.right.z + a.forward.z;
    const lx = sx * (w.x - this.origin.x - (sx < 0 ? 1 : 0));
    const lz = sz * (w.z - this.origin.z - (sz < 0 ? 1 : 0));
    return { u: this.dims.stake.u + (a.right.x !== 0 ? lx : lz), v: this.dims.stake.v + (a.forward.x !== 0 ? lx : lz), y: w.y - this.origin.y };
  }
  // World box (inclusive integer cells) of the validation volume
  volumeBox() {
    const v = this.dims.volume;
    const a = this.cell({ u: v.uMin, v: v.vMin, y: v.yMin });
    const b = this.cell({ u: v.uMax, v: v.vMax, y: v.yMax });
    return { min: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), z: Math.min(a.z, b.z) }, max: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), z: Math.max(a.z, b.z) } };
  }
  // World box of a fractional local box
  worldBox(b) {
    const a = this.point({ u: b.uMin, v: b.vMin, y: b.yMin });
    const c = this.point({ u: b.uMax, v: b.vMax, y: b.yMax });
    return { min: { x: Math.min(a.x, c.x), y: Math.min(a.y, c.y), z: Math.min(a.z, c.z) }, max: { x: Math.max(a.x, c.x), y: Math.max(a.y, c.y), z: Math.max(a.z, c.z) } };
  }
  platformCenter(y) {
    const f = this.dims.footprint;
    return this.point({ u: (f.uMin + f.uMax + 1) / 2, v: (f.vMin + f.vMax + 1) / 2, y });
  }
};

// src/pieces/piece.ts
import { LiquidType } from "@minecraft/server";
var Piece = class _Piece {
  constructor(id, step, cells, center) {
    this.id = id;
    this.step = step;
    this.cells = cells;
    this.center = center;
  }
  consumes = void 0;
  // item used up when placed
  unitsConsumed = 1;
  // how many of it (nails: three per board)
  tool = void 0;
  // item that must be in hand instead of the consumed one (the hammer)
  returns = void 0;
  // item given back when removed
  // The item to hold to place this piece
  get heldItem() {
    return this.tool ?? this.consumes;
  }
  countedFromWorld = false;
  // holes and ladders: the world says whether they are placed
  sequential = false;
  // boards and nails: within the step only the first pending one is marked and placeable
  needsAim = true;
  // false for the tent: using the item anywhere near the build is enough
  sound = Sounds.PLACE_WOOD;
  // Air, or a plant/snow layer that water would wash away
  static isFree(block) {
    try {
      if (block.isAir) return true;
      if (block.isLiquid || block.typeId.startsWith("scoutcamp:")) return false;
      return block.canBeDestroyedByLiquidSpread(LiquidType.Water);
    } catch {
      return false;
    }
  }
  static setAir(block) {
    try {
      block.setType("minecraft:air");
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] setAir: ${String(e)}`);
      return false;
    }
  }
  // Step used for the disassembly order (nails override this to count with their board)
  get effectiveStep() {
    return this.step;
  }
  // Pieces that come off together with this one, this one last
  removedWith(build) {
    void build;
    return [this];
  }
  // Fractional local box for the particle outline
  outline() {
    if (this.cells.length === 0) return void 0;
    const us = this.cells.map((c) => c.u);
    const vs = this.cells.map((c) => c.v);
    const ys = this.cells.map((c) => c.y);
    return { uMin: Math.min(...us), uMax: Math.max(...us) + 1, vMin: Math.min(...vs), vMax: Math.max(...vs) + 1, yMin: Math.min(...ys), yMax: Math.max(...ys) + 1 };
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
  canPlace(build) {
    const reads = this.readCells(build);
    if (!reads) return "unreadable";
    return reads.every((r) => this.cellIsFree(r, build)) ? "ok" : "blocked";
  }
  cellIsFree(r, build) {
    void build;
    return _Piece.isFree(r.block);
  }
  // Writes the piece into the world. Assumes canPlace returned "ok" in this same tick.
  write(build) {
    const reads = this.readCells(build);
    return reads !== void 0 && reads.map((r) => this.writeCell(r, build)).every(Boolean);
  }
  // Removes the piece from the world (all its cells, or only its states where the cell is shared)
  erase(build) {
    const reads = this.readCells(build);
    if (!reads) return false;
    for (const r of reads) this.eraseCell(r, build);
    return true;
  }
  // undefined = cells unreadable (leave the build alone)
  isIntact(build) {
    const reads = this.readCells(build);
    return reads && reads.every((r) => this.cellIsIntact(r, build));
  }
  // Debug "skip": put the piece in no matter what the player did
  force(build) {
    return this.canPlace(build) === "ok" && this.write(build);
  }
  dropReturns(build) {
    const dim = build.dimension();
    if (dim && this.returns) Safe.spawnItem(dim, this.returns, 1, build.frame.point(this.center));
  }
};

// src/pieces/tent.ts
var TentPiece = class extends Piece {
  // rolledItem: the item that is used up when the tent goes up and comes back when it is taken down
  constructor(dims, step, entityId, consumes) {
    const f = dims.footprint;
    super("tent", step, [], { u: (f.uMin + f.uMax + 1) / 2, v: (f.vMin + f.vMax + 1) / 2, y: dims.floorHeight + 1 });
    this.dims = dims;
    this.entityId = entityId;
    this.consumes = consumes;
    this.returns = consumes;
  }
  kind = "tent";
  needsAim = false;
  returns;
  // The entity sits at the ridge, 3 blocks above the floor, so its small hitbox never covers the bed or the boards
  ridge(build) {
    return build.frame.platformCenter(this.dims.floorHeight + 3);
  }
  // No cells: the marks outline the floor instead
  outline() {
    const f = this.dims.footprint;
    return { uMin: f.uMin, uMax: f.uMax + 1, vMin: f.vMin, vMax: f.vMax + 1, yMin: this.dims.floorHeight, yMax: this.dims.floorHeight };
  }
  canPlace(build) {
    const dim = build.dimension();
    if (!dim || !Safe.block(dim, this.ridge(build))) return "unreadable";
    return this.isIntact(build) ? "blocked" : "ok";
  }
  write(build) {
    const dim = build.dimension();
    if (!dim) return false;
    const yaw = Frame.yawOf(build.data.facing);
    try {
      const entity = dim.spawnEntity(this.entityId, this.ridge(build), { initialRotation: yaw });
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
    try {
      if (build.data.tentEntity) Safe.entity(build.data.tentEntity)?.remove();
    } catch {
    }
    build.data.tentEntity = void 0;
    if (build.layout.stake.canPlace(build) === "ok") build.layout.stake.write(build);
    return true;
  }
  isIntact(build) {
    return build.data.tentEntity !== void 0 && Safe.entity(build.data.tentEntity)?.typeId === this.entityId;
  }
  dropReturns(build) {
    const dim = build.dimension();
    if (dim) Safe.spawnItem(dim, this.returns, 1, build.frame.platformCenter(this.dims.floorHeight + 1));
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

// src/world/deck_cell.ts
import { BlockPermutation } from "@minecraft/server";
var DeckPx = { BEAM_BOTTOM: 1, BEAM_TOP: 7, JOIST_TOP: 12, BOARD_TOP: 16, NAIL_TOP: 17 };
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
      return new _DeckCell(joint, beam, lashed, joist, planks, nailed, Frame.isFacing(facing) ? facing : fallbackFacing);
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
    try {
      if (this.isEmpty) block.setType("minecraft:air");
      else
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

// src/helpers/vec.ts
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
  // Integers from a to b, both included
  static range(a, b) {
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  }
  static boxesOverlap(a, b) {
    return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.y <= b.max.y && a.max.y >= b.min.y && a.min.z <= b.max.z && a.max.z >= b.min.z;
  }
};

// src/systems/carry.ts
import { ItemLockMode, ItemStack as ItemStack2, system as system2, world as world2 } from "@minecraft/server";

// src/helpers/sound.ts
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
var Carry = class _Carry {
  static TICK = 4;
  // how often the carried slot is checked; stray logs are scanned every 5th time
  slots = /* @__PURE__ */ new Map();
  // player id → hotbar slot holding the carried log (mirrored in Props.PLAYER_CARRY_SLOT)
  started = false;
  ticks = 0;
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
    world2.afterEvents.entityDie.subscribe((ev) => Safe.guarded("carry.die", () => this.onDeath(ev.deadEntity.id)), { entityTypes: ["minecraft:player"] });
    world2.afterEvents.playerSpawn.subscribe((ev) => ev.initialSpawn && Safe.guarded("carry.spawn", () => this.revalidate(ev.player)));
    world2.afterEvents.playerLeave.subscribe((ev) => this.slots.delete(ev.playerId));
    system2.runInterval(() => {
      const scanStrays = ++this.ticks % 5 === 0;
      Safe.guarded("carry.tick", () => world2.getAllPlayers().forEach((p) => Safe.guarded("carry.player", () => this.tickPlayer(p, scanStrays))));
    }, _Carry.TICK);
    Safe.guarded("carry.start", () => world2.getAllPlayers().forEach((p) => this.revalidate(p)));
  }
  // True only when the selected slot really holds the locked log (the map alone is not trusted)
  isCarrying(player) {
    const slot = this.carrySlotOf(player);
    const inv = Safe.inventory(player);
    return slot !== void 0 && inv !== void 0 && _Carry.selectedSlot(player) === slot && _Carry.isCarriedForm(_Carry.item(inv, slot));
  }
  // Removes the carried log from the hand once it has been placed in the build
  consumeCarriedLog(player) {
    const slot = this.carrySlotOf(player);
    const inv = Safe.inventory(player);
    if (!this.isCarrying(player) || slot === void 0 || !inv || !_Carry.setItem(inv, slot, void 0)) return false;
    this.clearCarry(player);
    return true;
  }
  // Puts a locked log into the selected slot when it is empty and the player carries nothing
  giveCarriedLog(player) {
    const inv = Safe.inventory(player);
    const selected = _Carry.selectedSlot(player);
    if (!inv || selected === void 0 || this.liveCarrySlot(player, inv) !== void 0 || _Carry.item(inv, selected) !== void 0) return false;
    return this.placeCarriedLog(player, inv, selected);
  }
  // Spawns a ground log lying at `location` (feet position), or at the nearest free spot around it so logs never
  // pile up on one another. False when the position cannot be read or the spawn fails; the caller must then
  // keep the item form.
  spawnGroundLog(dimension, location, yaw) {
    const at = this.freeSpotNear(dimension, location);
    if (!at) return false;
    try {
      const entity = dimension.spawnEntity(Entities.GROUND_LOG, { x: at.x, y: at.y + 0.5, z: at.z });
      if (!entity.isValid) return false;
      if (yaw !== void 0) entity.setRotation({ x: 0, y: yaw });
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] spawnGroundLog: ${String(e)}`);
      return false;
    }
  }
  // The spot itself, then a ring of 8 at 1.5 blocks, then one at 3: the first with no other ground log within 1.2
  freeSpotNear(dimension, location) {
    const candidates = [location];
    for (const r of [1.5, 3])
      for (let i = 0; i < 8; i++) candidates.push({ x: location.x + Math.cos(i * Math.PI / 4) * r, y: location.y, z: location.z + Math.sin(i * Math.PI / 4) * r });
    for (const c of candidates) {
      if (!Safe.block(dimension, c)) continue;
      try {
        if (dimension.getEntities({ type: Entities.GROUND_LOG, location: c, maxDistance: 1.2 }).length === 0) return c;
      } catch {
        return c;
      }
    }
    return void 0;
  }
  // ---- helpers around the API ----
  static isLongLog(item) {
    return item !== void 0 && item.typeId === Items.LONG_LOG;
  }
  static isCarriedForm(item) {
    return _Carry.isLongLog(item) && item.lockMode === ItemLockMode.slot;
  }
  static makeCarriedLog() {
    const item = new ItemStack2(Items.LONG_LOG, 1);
    item.lockMode = ItemLockMode.slot;
    item.keepOnDeath = true;
    return item;
  }
  static item(inv, slot) {
    try {
      return inv.getItem(slot);
    } catch {
      return void 0;
    }
  }
  static setItem(inv, slot, item) {
    try {
      inv.setItem(slot, item);
      return true;
    } catch {
      return false;
    }
  }
  static selectedSlot(player) {
    try {
      return Safe.isInt(player.selectedSlotIndex) && player.selectedSlotIndex >= 0 && player.selectedSlotIndex < 9 ? player.selectedSlotIndex : void 0;
    } catch {
      return void 0;
    }
  }
  static yaw(player) {
    try {
      return player.getRotation().y;
    } catch {
      return void 0;
    }
  }
  // ---- state ----
  carrySlotOf(player) {
    const inMap = this.slots.get(player.id);
    if (inMap !== void 0) return inMap;
    try {
      const v = player.getDynamicProperty(Props.PLAYER_CARRY_SLOT);
      if (Safe.isInt(v) && v >= 0 && v < 9) this.slots.set(player.id, v);
      return this.slots.get(player.id);
    } catch {
      return void 0;
    }
  }
  // The carry slot, but only while it still holds a long log; a stale record is forgotten on the spot
  liveCarrySlot(player, inv) {
    const slot = this.carrySlotOf(player);
    if (slot !== void 0 && _Carry.isLongLog(_Carry.item(inv, slot))) return slot;
    if (slot !== void 0) this.clearCarry(player);
    return void 0;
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
      player.removeEffect("slowness");
    } catch {
    }
  }
  applyWeight(player) {
    try {
      player.addEffect("slowness", _Carry.TICK * 3 + 10, { amplifier: 0, showParticles: false });
    } catch {
    }
  }
  // Writes a fresh locked log into `slot` and records the carry. Verifies the write before trusting it.
  placeCarriedLog(player, inv, slot) {
    if (!_Carry.setItem(inv, slot, _Carry.makeCarriedLog()) || !_Carry.isCarriedForm(_Carry.item(inv, slot))) return false;
    this.setCarry(player, slot);
    return true;
  }
  dropAtFeet(player) {
    try {
      return this.spawnGroundLog(player.dimension, player.location, _Carry.yaw(player));
    } catch {
      return false;
    }
  }
  // ---- pick up / death / reconnect ----
  pickUp(playerId, entityId) {
    const entity = Safe.entity(entityId);
    const player = Safe.player(playerId);
    if (!entity || entity.typeId !== Entities.GROUND_LOG || !player) return;
    const inv = Safe.inventory(player);
    const selected = _Carry.selectedSlot(player);
    if (!inv || selected === void 0) return;
    if (this.liveCarrySlot(player, inv) !== void 0 || _Carry.item(inv, selected) !== void 0) {
      Text.send(player, Text.t(this.liveCarrySlot(player, inv) !== void 0 ? Keys.MSG_ALREADY_CARRYING : Keys.MSG_HAND_BUSY));
      return Sound.to(player, Sounds.DENIED);
    }
    if (!this.placeCarriedLog(player, inv, selected)) return;
    try {
      entity.remove();
    } catch (e) {
      console.warn(`[scoutcamp] ground log remove: ${String(e)}`);
      _Carry.setItem(inv, selected, void 0);
      return this.clearCarry(player);
    }
    Sound.to(player, Sounds.LOG_HANDLE);
    Text.send(player, Text.t(Keys.MSG_LOG_TAKEN));
  }
  // The item has keepOnDeath, so it is still in the slot: spawn the ground form at the death spot, then clear
  onDeath(playerId) {
    const player = Safe.player(playerId);
    const slot = player && this.carrySlotOf(player);
    const inv = player && Safe.inventory(player);
    if (!player || slot === void 0 || !inv) return;
    if (!_Carry.isLongLog(_Carry.item(inv, slot))) return this.clearCarry(player);
    if (!this.dropAtFeet(player)) return;
    _Carry.setItem(inv, slot, void 0);
    this.clearCarry(player);
  }
  // Re-checks a persisted carry (reconnect, /reload): keep it, drop it to the ground, or forget it
  revalidate(player) {
    const slot = player.isValid ? this.carrySlotOf(player) : void 0;
    const inv = slot !== void 0 ? Safe.inventory(player) : void 0;
    if (slot === void 0 || !inv) return;
    const item = _Carry.item(inv, slot);
    if (!_Carry.isLongLog(item)) return this.clearCarry(player);
    if (_Carry.selectedSlot(player) !== slot) return this.dropCarried(player, inv, slot);
    this.normalizeCarried(player, inv, slot, item);
    this.applyWeight(player);
  }
  // ---- interval ----
  tickPlayer(player, scanStrays) {
    const inv = player.isValid ? Safe.inventory(player) : void 0;
    if (!inv) return;
    this.tickCarried(player, inv);
    if (scanStrays) this.tickStrays(player, inv);
  }
  // Drops the carried log when the hotbar selection changed; otherwise keeps it normalized and heavy
  tickCarried(player, inv) {
    const slot = this.carrySlotOf(player);
    if (slot === void 0) return;
    const item = _Carry.item(inv, slot);
    if (!_Carry.isLongLog(item)) return this.clearCarry(player);
    const selected = _Carry.selectedSlot(player);
    if (selected === void 0) return;
    if (selected !== slot) return this.dropCarried(player, inv, slot);
    this.normalizeCarried(player, inv, slot, item);
    this.applyWeight(player);
  }
  // Long logs outside the carried slot, or not locked, come from crafting or commands: the first one is
  // taken in hand if possible, every other one goes to the ground
  tickStrays(player, inv) {
    for (let i = 0; i < inv.size; i++) {
      const item = _Carry.item(inv, i);
      if (!_Carry.isLongLog(item)) continue;
      const carrySlot = this.carrySlotOf(player);
      if (i === carrySlot && _Carry.isCarriedForm(item)) continue;
      const selected = _Carry.selectedSlot(player);
      if (carrySlot === void 0 && selected === i) {
        this.setCarry(player, i);
        this.normalizeCarried(player, inv, i, item);
        Sound.to(player, Sounds.LOG_HANDLE);
        Text.send(player, Text.t(Keys.MSG_LOG_TAKEN));
        continue;
      }
      if (carrySlot === void 0 && selected !== void 0 && _Carry.item(inv, selected) === void 0) {
        if (!this.placeCarriedLog(player, inv, selected)) continue;
        Sound.to(player, Sounds.LOG_HANDLE);
        Text.send(player, Text.t(Keys.MSG_LOG_TAKEN));
        if (item.amount <= 1) {
          _Carry.setItem(inv, i, void 0);
          continue;
        }
        const rest = item.clone();
        rest.amount = item.amount - 1;
        if (_Carry.setItem(inv, i, rest)) this.spillStack(player, inv, i, rest);
        continue;
      }
      this.spillStack(player, inv, i, item);
    }
  }
  // Puts every unit of a stray stack on the ground; whatever cannot be spawned stays in the slot
  spillStack(player, inv, slot, item) {
    let remaining = Math.max(1, item.amount);
    while (remaining > 0 && this.dropAtFeet(player)) remaining--;
    if (remaining === item.amount) return;
    let rest;
    if (remaining > 0) {
      rest = item.clone();
      rest.amount = remaining;
    }
    _Carry.setItem(inv, slot, rest);
    Sound.to(player, Sounds.LOG_HANDLE);
    Text.send(player, Text.t(Keys.MSG_LOG_DROPPED));
  }
  // Ground form first, then the slot is cleared
  dropCarried(player, inv, slot) {
    if (!this.dropAtFeet(player)) return;
    _Carry.setItem(inv, slot, void 0);
    this.clearCarry(player);
    Sound.to(player, Sounds.LOG_HANDLE);
    Text.send(player, Text.t(Keys.MSG_LOG_DROPPED));
  }
  // A carried stack is exactly one locked, death-proof log; surplus units go to the ground one by one
  normalizeCarried(player, inv, slot, item) {
    if (!this.slots.has(player.id)) this.setCarry(player, slot);
    let amount = item.amount;
    while (amount > 1 && this.dropAtFeet(player)) amount--;
    if (amount === item.amount && item.lockMode === ItemLockMode.slot && item.keepOnDeath) return;
    const fixed = item.clone();
    fixed.amount = amount;
    fixed.lockMode = ItemLockMode.slot;
    fixed.keepOnDeath = true;
    _Carry.setItem(inv, slot, fixed);
  }
};
var carry = new Carry();

// src/pieces/deck_piece.ts
var DeckPiece = class extends Piece {
  constructor(id, step, cells, center, deck) {
    super(id, step, cells, center);
    this.deck = deck;
  }
  // Sharing a deck block is fine unless this piece is already in it
  cellIsFree(r, build) {
    const cell = DeckCell.fromBlock(r.block, build.data.facing);
    return cell ? !cell.has(this.deck) : Piece.isFree(r.block);
  }
  writeCell(r, build) {
    return (DeckCell.fromBlock(r.block, build.data.facing) ?? DeckCell.empty(build.data.facing)).add(this.deck).applyTo(r.block);
  }
  eraseCell(r, build) {
    DeckCell.fromBlock(r.block, build.data.facing)?.remove(this.deck).applyTo(r.block);
  }
  cellIsIntact(r, build) {
    return DeckCell.fromBlock(r.block, build.data.facing)?.has(this.deck) === true;
  }
};

// src/pieces/log_piece.ts
var LogPiece = class extends DeckPiece {
  consumes = Items.LONG_LOG;
  returns = Items.LONG_LOG;
  dropReturns(build) {
    const dim = build.dimension();
    if (!dim) return;
    const at = build.frame.point(this.center);
    carry.spawnGroundLog(dim, { x: at.x, y: Math.floor(at.y) + 0.1, z: at.z }, Frame.yawOf(build.data.facing) + this.dropYawOffset);
  }
};

// src/pieces/beam.ts
var BeamPiece = class extends LogPiece {
  kind = "beam";
  constructor(v, uMin, uMax, deckY) {
    super(
      `beam_v${v}`,
      4,
      Vec.range(uMin, uMax).map((u) => ({ u, v, y: deckY })),
      { u: (uMin + uMax + 1) / 2, v: v + 0.5, y: deckY + 0.25 },
      { beam: true }
    );
  }
  get dropYawOffset() {
    return 90;
  }
  outline() {
    const b = super.outline();
    return b && { ...b, vMin: b.vMin + 5 / 16, vMax: b.vMax - 5 / 16, yMin: b.yMin + DeckPx.BEAM_BOTTOM / 16, yMax: b.yMin + DeckPx.BEAM_TOP / 16 };
  }
};

// src/pieces/board.ts
var BoardPiece = class _BoardPiece extends DeckPiece {
  constructor(v, half, uMin, uMax, deckY) {
    super(
      `board_v${v}_${half}`,
      8,
      Vec.range(uMin, uMax).map((u) => ({ u, v, y: deckY })),
      { u: (uMin + uMax + 1) / 2, v: v + (half === "a" ? 0.25 : 0.75), y: deckY + 0.8 },
      { planksBit: half === "a" ? 1 : 2 }
    );
    this.v = v;
    this.half = half;
  }
  kind = "board";
  consumes = Items.BOARD;
  returns = Items.BOARD;
  sound = Sounds.PLACE_BOARD;
  sequential = true;
  // Outline of a board or of its nails: the half of the row it occupies, between the joists and its top
  static box(cells, half, topPx) {
    const first = cells[0];
    const last = cells[cells.length - 1];
    if (!first || !last) return void 0;
    const vMin = first.v + (half === "a" ? 0 : 0.5);
    return { uMin: first.u, uMax: last.u + 1, vMin, vMax: vMin + 0.5, yMin: first.y + DeckPx.JOIST_TOP / 16, yMax: first.y + topPx / 16 };
  }
  // Its nails come off with it (and are lost)
  removedWith(build) {
    const nail = build.layout.byId(`nail_v${this.v}_${this.half}`);
    return nail && build.isPlaced(nail.id) ? [nail, this] : [this];
  }
  outline() {
    return _BoardPiece.box(this.cells, this.half, DeckPx.BOARD_TOP);
  }
};

// src/pieces/hole.ts
var HolePiece = class extends Piece {
  kind = "hole";
  countedFromWorld = true;
  constructor(index, corner) {
    super(`hole_${index}`, 2, [{ u: corner.u, v: corner.v, y: -1 }], { u: corner.u + 0.5, v: corner.v + 0.5, y: -0.5 });
  }
  // Debug skip: the ground block goes away whatever it is
  force(build) {
    return this.write(build);
  }
  writeCell(r) {
    return Piece.setAir(r.block);
  }
  eraseCell() {
  }
  // a hole is not filled back in
  cellIsIntact(r) {
    return r.block.isAir || r.block.typeId === Blocks.POST;
  }
};

// src/pieces/joist.ts
var JoistPiece = class extends DeckPiece {
  kind = "joist";
  consumes = Items.JOIST;
  returns = Items.JOIST;
  constructor(u, state, vMin, vMax, deckY) {
    super(
      `joist_u${u}`,
      6,
      Vec.range(vMin, vMax).map((v) => ({ u, v, y: deckY })),
      { u: u + (state === "offset" ? 1 : 0.5), v: (vMin + vMax + 1) / 2, y: deckY + 0.6 },
      { joist: state }
    );
  }
  outline() {
    const b = super.outline();
    const offset = this.deck.joist === "offset" ? 0.5 : 0;
    return b && { ...b, uMin: b.uMin + 6 / 16 + offset, uMax: b.uMax - 6 / 16 + offset, yMin: b.yMin + DeckPx.BEAM_TOP / 16, yMax: b.yMin + DeckPx.JOIST_TOP / 16 };
  }
};

// src/pieces/ladder.ts
import { BlockPermutation as BlockPermutation2 } from "@minecraft/server";
var LadderPiece = class _LadderPiece extends Piece {
  kind = "ladder";
  consumes = Items.LADDER;
  returns = Items.LADDER;
  countedFromWorld = true;
  constructor(u, v, y) {
    super(`ladder_${y}`, 7, [{ u, v, y }], { u: u + 0.5, v: v + 0.5, y: y + 0.5 });
  }
  // Vanilla facing_direction (2 north, 3 south, 4 west, 5 east) is where the ladder's front points: away from the post at +v
  static facingDirection(facing) {
    return { north: 3, east: 4, south: 2, west: 5 }[facing];
  }
  writeCell(r, build) {
    try {
      r.block.setPermutation(BlockPermutation2.resolve(Blocks.LADDER, { facing_direction: _LadderPiece.facingDirection(build.data.facing) }));
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] ladder: ${String(e)}`);
      return false;
    }
  }
  eraseCell(r) {
    if (r.block.typeId === Blocks.LADDER) Piece.setAir(r.block);
  }
  cellIsIntact(r) {
    return r.block.typeId === Blocks.LADDER;
  }
};

// src/pieces/lash.ts
var LashPiece = class extends DeckPiece {
  kind = "lash";
  consumes = Items.ROPE;
  returns = Items.ROPE;
  sound = Sounds.LASH;
  constructor(index, corner, deckY) {
    super(`lash_${index}`, 5, [{ u: corner.u, v: corner.v, y: deckY }], { u: corner.u + 0.5, v: corner.v + 0.5, y: deckY + 0.25 }, { lashed: true });
  }
  outline() {
    const b = super.outline();
    return b && { uMin: b.uMin + 3 / 16, uMax: b.uMax - 3 / 16, vMin: b.vMin + 3 / 16, vMax: b.vMax - 3 / 16, yMin: b.yMin, yMax: b.yMin + 0.5 };
  }
};

// src/pieces/nail.ts
var NailPiece = class _NailPiece extends DeckPiece {
  constructor(v, half, uMin, uMax, deckY) {
    super(
      `nail_v${v}_${half}`,
      9,
      Vec.range(uMin, uMax).map((u) => ({ u, v, y: deckY })),
      { u: (uMin + uMax + 1) / 2, v: v + (half === "a" ? 0.25 : 0.75), y: deckY + 0.9 },
      { nailedBit: half === "a" ? 1 : 2 }
    );
    this.half = half;
    this.boardId = `board_v${v}_${half}`;
  }
  static PER_BOARD = 3;
  kind = "nail";
  consumes = Items.NAIL;
  unitsConsumed = _NailPiece.PER_BOARD;
  tool = Items.HAMMER;
  sequential = true;
  sound = Sounds.NAIL;
  boardId;
  get effectiveStep() {
    return 8;
  }
  outline() {
    return BoardPiece.box(this.cells, this.half, DeckPx.NAIL_TOP);
  }
};

// src/pieces/post.ts
import { BlockPermutation as BlockPermutation3 } from "@minecraft/server";
var PostPiece = class extends LogPiece {
  // notchFacesLowV: the half-lap notch faces away from the platform
  constructor(index, corner, deckY, notchFacesLowV) {
    super(
      `post_${index}`,
      3,
      Vec.range(-1, deckY).map((y) => ({ u: corner.u, v: corner.v, y })),
      { u: corner.u + 0.5, v: corner.v + 0.5, y: (deckY - 1) / 2 },
      { joint: notchFacesLowV ? "vneg" : "vpos" }
    );
    this.deckY = deckY;
  }
  kind = "post";
  get dropYawOffset() {
    return 0;
  }
  cellIsFree(r, build) {
    return r.local.y < this.deckY ? Piece.isFree(r.block) : super.cellIsFree(r, build);
  }
  writeCell(r, build) {
    if (r.local.y >= this.deckY) return super.writeCell(r, build);
    try {
      r.block.setPermutation(BlockPermutation3.resolve(Blocks.POST, { [BlockStates.PART]: r.local.y < 0 ? "buried" : "middle" }));
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] post permutation: ${String(e)}`);
      return false;
    }
  }
  eraseCell(r, build) {
    if (r.local.y >= this.deckY) super.eraseCell(r, build);
    else if (r.block.typeId === Blocks.POST) Piece.setAir(r.block);
  }
  cellIsIntact(r, build) {
    return r.local.y < this.deckY ? r.block.typeId === Blocks.POST : super.cellIsIntact(r, build);
  }
};

// src/pieces/stake.ts
var StakePiece = class extends Piece {
  kind = "stake";
  constructor(cell) {
    super("stake", 1, [cell], { u: cell.u + 0.5, v: cell.v + 0.5, y: cell.y + 0.5 });
  }
  // Gives back the plan of whatever construction the stake started
  dropReturns(build) {
    const dim = build.dimension();
    if (dim) Safe.spawnItem(dim, build.layout.planItem, 1, build.frame.point(this.center));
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
    if (r.block.typeId === Blocks.STAKE) Piece.setAir(r.block);
  }
  cellIsIntact(r) {
    return r.block.typeId === Blocks.STAKE;
  }
};

// src/layouts/layout.ts
var Layout = class {
  // constructions without a tent (a table, a grill) leave it undefined
  get stepCount() {
    return Math.max(...this.pieces.map((p) => p.step));
  }
  byId(id) {
    return this.pieces.find((p) => p.id === id);
  }
  ofStep(step) {
    return this.pieces.filter((p) => p.step === step);
  }
  // The item the player must hold in a step (undefined for steps checked against the world, like holes)
  stepItem(step) {
    return this.ofStep(step)[0]?.heldItem;
  }
  // Bill of materials: every item the pieces consume, with how many (nails per board, not per nail piece), and
  // one of each tool
  materials() {
    const out = /* @__PURE__ */ new Map();
    for (const p of this.pieces) {
      if (p.consumes) out.set(p.consumes, (out.get(p.consumes) ?? 0) + p.unitsConsumed);
      if (p.tool && !out.has(p.tool)) out.set(p.tool, 1);
    }
    return out;
  }
};

// src/layouts/arched_platform.ts
var ArchedPlatformLayout = class extends Layout {
  stake = new StakePiece({ u: 1, v: -1, y: 0 });
  // archRows: the v of each arch (beam row). Posts of the first arch are notched toward -v, the others toward +v.
  platformPieces(archRows) {
    const { corners, footprint: fp, ladder, deckY } = this.dims;
    const rows = Vec.range(fp.vMin, fp.vMax);
    const halves = ["a", "b"];
    return [
      this.stake,
      ...corners.map((c, i) => new HolePiece(i, c)),
      ...corners.map((c, i) => new PostPiece(i, c, deckY, c.v === fp.vMin)),
      ...archRows.map((v) => new BeamPiece(v, fp.uMin, fp.uMax, deckY)),
      ...corners.map((c, i) => new LashPiece(i, c, deckY)),
      new JoistPiece(0, "center", fp.vMin, fp.vMax, deckY),
      new JoistPiece(1, "offset", fp.vMin, fp.vMax, deckY),
      new JoistPiece(3, "center", fp.vMin, fp.vMax, deckY),
      ...ladder.ys.map((y) => new LadderPiece(ladder.u, ladder.v, y)),
      ...rows.flatMap((v) => halves.map((h) => new BoardPiece(v, h, fp.uMin, fp.uMax, deckY))),
      ...rows.flatMap((v) => halves.map((h) => new NailPiece(v, h, fp.uMin, fp.uMax, deckY)))
    ];
  }
};

// src/layouts/big_tent.ts
var BigTentLayout = class extends ArchedPlatformLayout {
  id = "big_tent";
  planItem = Items.BIG_TENT_PLAN;
  dims = {
    stake: { u: 1, v: -1, y: 0 },
    footprint: { uMin: 0, uMax: 3, vMin: 0, vMax: 6 },
    volume: { uMin: -1, uMax: 3, vMin: -1, vMax: 6, yMin: -1, yMax: 5 },
    corners: [
      { u: 0, v: 0 },
      { u: 3, v: 0 },
      { u: 0, v: 3 },
      { u: 3, v: 3 },
      { u: 0, v: 6 },
      { u: 3, v: 6 }
    ],
    ladder: { u: 0, v: -1, ys: [0, 1, 2] },
    deckY: 2,
    floorHeight: 2 + DeckPx.BOARD_TOP / 16,
    mobFreeRadius: 32
  };
  tent = new TentPiece(this.dims, 10, Entities.BIG_TENT, Items.ROLLED_BIG_TENT);
  pieces = this.platformPieces([0, 3, 6]).concat(this.tent);
};

// src/layouts/small_tent.ts
var SmallTentLayout = class extends ArchedPlatformLayout {
  id = "small_tent";
  planItem = Items.TENT_PLAN;
  dims = {
    stake: { u: 1, v: -1, y: 0 },
    footprint: { uMin: 0, uMax: 3, vMin: 0, vMax: 3 },
    volume: { uMin: -1, uMax: 3, vMin: -1, vMax: 3, yMin: -1, yMax: 5 },
    corners: [
      { u: 0, v: 0 },
      { u: 3, v: 0 },
      { u: 0, v: 3 },
      { u: 3, v: 3 }
    ],
    ladder: { u: 0, v: -1, ys: [0, 1, 2] },
    deckY: 2,
    floorHeight: 2 + DeckPx.BOARD_TOP / 16,
    mobFreeRadius: 24
  };
  tent = new TentPiece(this.dims, 10, Entities.TENT, Items.ROLLED_TENT);
  pieces = this.platformPieces([0, 3]).concat(this.tent);
};

// src/layouts/registry.ts
var Layouts = class _Layouts {
  static first = new SmallTentLayout();
  static all = [_Layouts.first, new BigTentLayout()];
  static byId(id) {
    return _Layouts.all.find((l) => l.id === id);
  }
  static byPlan(itemId) {
    return _Layouts.all.find((l) => l.planItem === itemId);
  }
  // The construction unlocked by finishing this one
  static after(layout) {
    return _Layouts.all[_Layouts.all.indexOf(layout) + 1];
  }
};

// src/progress.ts
import { ItemStack as ItemStack3 } from "@minecraft/server";
var Progress = class {
  of(playerId) {
    const player = Safe.player(playerId);
    const raw = player ? Safe.playerProperty(player, Props.PLAYER_BOOK) : void 0;
    const data = typeof raw === "string" ? Safe.json(raw) : void 0;
    const book2 = { finished: {}, unlocked: [Layouts.first.id] };
    if (!Safe.isRecord(data)) return book2;
    if (Safe.isRecord(data.finished)) {
      for (const [id, n] of Object.entries(data.finished)) if (Layouts.byId(id) && Safe.isInt(n)) book2.finished[id] = n;
    }
    if (Safe.isStringArray(data.unlocked)) {
      for (const id of data.unlocked) if (Layouts.byId(id) && !book2.unlocked.includes(id)) book2.unlocked.push(id);
    }
    return book2;
  }
  isUnlocked(playerId, layout) {
    return this.of(playerId).unlocked.includes(layout.id);
  }
  // Finished builds of this player that were not written down yet (they were offline when it happened)
  catchUp(player) {
    for (const b of store.all()) if (b.data.owner === player.id && b.data.complete && !b.data.recorded && this.recordFinished(player.id, b.layout)) b.markRecorded();
  }
  // One more finished construction in the book; the first time, the next plan is unlocked and handed over.
  // False when the owner is offline: the build stays unrecorded and catchUp writes it when they return.
  recordFinished(playerId, layout) {
    const player = Safe.player(playerId);
    if (!player) return false;
    const book2 = this.of(playerId);
    book2.finished[layout.id] = (book2.finished[layout.id] ?? 0) + 1;
    const next = Layouts.after(layout);
    const unlocking = next !== void 0 && !book2.unlocked.includes(next.id);
    if (next && unlocking) book2.unlocked.push(next.id);
    Safe.setPlayerProperty(player, Props.PLAYER_BOOK, JSON.stringify(book2));
    if (!next || !unlocking) return true;
    const inv = Safe.inventory(player);
    try {
      const rest = inv?.addItem(new ItemStack3(next.planItem, 1));
      if (rest) player.dimension.spawnItem(rest, player.location);
    } catch (e) {
      console.warn(`[scoutcamp] unlock ${next.id}: ${String(e)}`);
    }
    Text.send(player, Text.t(Keys.MSG_UNLOCKED, Text.t(Keys.LAYOUT_NAME(next.id))));
    return true;
  }
};
var progress = new Progress();

// src/systems/hud.ts
import { system as system3, world as world3 } from "@minecraft/server";
var Hud = class _Hud {
  static NEAR_RANGE = 16;
  // a player this close to a build sees its bar and step titles
  static MARKS_RANGE = 24;
  // and this close, the particle marks
  completedAt = /* @__PURE__ */ new Map();
  start() {
    system3.runInterval(() => Safe.guarded("hud.bar", () => this.updateBars()), 10);
    system3.runInterval(() => Safe.guarded("hud.marks", () => this.drawMarks()), 20);
  }
  barFor(build, progress2) {
    if (progress2.step > build.layout.stepCount) return Text.t(Keys.BAR_DONE(build.layout.id));
    if (progress2.step === 1 || progress2.step === build.layout.stepCount) return Text.t(Keys.BAR_STEP(build.layout.id, progress2.step));
    return Text.t(Keys.BAR_STEP(build.layout.id, progress2.step), String(progress2.done));
  }
  // Step completed → sound + title for everyone near; otherwise a short progress line for the player who acted
  announceChange(build, before, actor) {
    const after = build.progress();
    const stepName = (step) => Text.t(Keys.STEP_NAME(build.layout.id, step));
    if (after.step > before.step && after.step <= build.layout.stepCount) {
      const dim = build.dimension();
      if (dim) Sound.at(dim, build.frame.platformCenter(1), Sounds.STEP_DONE);
      for (const p of this.playersNear(build, _Hud.NEAR_RANGE))
        Text.title(p, Text.t(Keys.TITLE_STEP_DONE, stepName(before.step)), Text.t(Keys.TITLE_NEXT, stepName(after.step)));
    } else if (actor && after.step === before.step && after.done !== before.done && after.step <= build.layout.stepCount) {
      Text.send(actor, Text.t(Keys.MSG_PROGRESS, stepName(after.step), `${after.done}/${after.total}`));
    }
  }
  // The tent went up: fanfare, particles, final title
  announceFinished(build, actor) {
    this.completedAt.set(build.data.id, system3.currentTick);
    const dim = build.dimension();
    const c = build.frame.platformCenter(build.layout.dims.floorHeight + 1);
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
    for (const p of this.playersNear(build, _Hud.MARKS_RANGE)) Text.title(p, Text.t(Keys.TITLE_FINISHED(build.layout.id)), Text.t(Keys.TITLE_FINISHED_SUB(build.layout.id)));
    if (actor) Text.send(actor, Text.t(Keys.BAR_DONE(build.layout.id)));
  }
  // Pieces that disappeared without a player breaking them: everyone near hears which ones
  announceLost(build, lost) {
    const kinds = [...new Set(lost.map((p) => p.kind))];
    for (const p of this.playersNear(build, _Hud.MARKS_RANGE)) for (const kind of kinds) Text.send(p, Text.t(Keys.MSG_PIECE_LOST, Text.t(Keys.PIECE(kind))));
  }
  playersNear(build, range) {
    try {
      const c = build.frame.platformCenter(1);
      return world3.getAllPlayers().filter((p) => p.isValid && p.dimension.id === build.data.dimension && Math.hypot(p.location.x - c.x, p.location.y - c.y, p.location.z - c.z) <= range);
    } catch {
      return [];
    }
  }
  // Outline of a box drawn with particles only this player sees: one per block of edge, at most 80 per box
  drawBox(player, { min, max }, particle) {
    const axis = (a, b) => {
      const n = Math.max(1, Math.round(b - a));
      return Vec.range(0, n).map((i) => a + (b - a) * i / n);
    };
    const points = [];
    for (const x of axis(min.x, max.x)) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) points.push({ x, y, z });
    for (const y of axis(min.y, max.y)) for (const x of [min.x, max.x]) for (const z of [min.z, max.z]) points.push({ x, y, z });
    for (const z of axis(min.z, max.z)) for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) points.push({ x, y, z });
    const stride = Math.max(1, Math.ceil(points.length / 80));
    try {
      for (let i = 0; i < points.length; i += stride) player.spawnParticle(particle, points[i] ?? min);
    } catch {
    }
  }
  updateBars() {
    for (const player of world3.getAllPlayers()) {
      if (!player.isValid || Layouts.byPlan(Safe.mainhand(player)?.typeId ?? "")) continue;
      const build = store.nearest(player.dimension.id, player.location, _Hud.NEAR_RANGE, true);
      if (build) {
        Text.actionBar(player, this.barFor(build, build.progress()));
        continue;
      }
      const done = store.nearest(player.dimension.id, player.location, _Hud.NEAR_RANGE, false);
      const when = done && this.completedAt.get(done.data.id);
      if (done && when !== void 0 && system3.currentTick - when < 1200) Text.actionBar(player, Text.t(Keys.BAR_DONE(done.layout.id)));
    }
  }
  // Is the point within the player's field of view (roughly a 140 degree cone)?
  static looksAt(player, point) {
    try {
      const head = player.getHeadLocation();
      const view = player.getViewDirection();
      const d = Vec.distance(head, point);
      return d < 2 || ((point.x - head.x) * view.x + (point.y - head.y) * view.y + (point.z - head.z) * view.z) / d > 0.35;
    } catch {
      return false;
    }
  }
  drawMarks() {
    for (const build of store.all()) {
      if (build.data.complete) continue;
      const players = this.playersNear(build, _Hud.MARKS_RANGE).filter((p) => _Hud.looksAt(p, build.frame.platformCenter(1)));
      const progress2 = build.progress();
      if (players.length === 0 || progress2.step > build.layout.stepCount) continue;
      const pending = build.pendingPieces(progress2.step);
      const boxes = pending.slice(0, pending[0]?.sequential ? 1 : void 0).flatMap((p) => {
        const local = p.outline();
        return local ? [build.frame.worldBox(local)] : [];
      });
      for (const player of players) for (const box of boxes) this.drawBox(player, box, Particles.WHITE);
    }
  }
};
var hud = new Hud();

// src/build.ts
var Build = class {
  constructor(data, layout) {
    this.data = data;
    this.layout = layout;
    this.frame = new Frame(data.origin, data.facing, layout.dims);
    this.placedSet = new Set(data.placed);
  }
  frame;
  placedSet;
  dimension() {
    return Safe.dimension(this.data.dimension);
  }
  isPlaced(pieceId) {
    return this.placedSet.has(pieceId);
  }
  setPlaced(pieceId, on) {
    if (on === this.placedSet.has(pieceId)) return false;
    if (on) this.placedSet.add(pieceId);
    else this.placedSet.delete(pieceId);
    this.data.placed = [...this.placedSet];
    return true;
  }
  // The owner's Golden Book caught up with this finished build (when they were offline at the time)
  markRecorded() {
    this.data.recorded = true;
    store.save(this);
  }
  placedPieces() {
    return this.layout.pieces.filter((p) => this.placedSet.has(p.id));
  }
  // The current step is the first one with a pending piece, so removing a piece moves the build back
  progress() {
    for (let step = 1; step <= this.layout.stepCount; step++) {
      const pieces = this.layout.ofStep(step);
      const done = pieces.filter((p) => this.placedSet.has(p.id)).length;
      if (done < pieces.length) return { step, done, total: pieces.length };
    }
    return { step: this.layout.stepCount + 1, done: 1, total: 1 };
  }
  pendingPieces(step) {
    return this.layout.ofStep(step).filter((p) => !this.placedSet.has(p.id));
  }
  // The latest placed step as the disassembly order sees it (nails count with their board)
  highestEffectiveStep() {
    let step = 0;
    let kind = "stake";
    for (const p of this.placedPieces()) {
      if (p.effectiveStep <= step) continue;
      step = p.effectiveStep;
      kind = p.kind === "nail" ? "board" : p.kind;
    }
    return { step, kind };
  }
  // Pieces (placed or not) that occupy a world cell
  piecesAt(cell) {
    return this.layout.pieces.filter(
      (p) => p.cells.some((c) => {
        const w = this.frame.cell(c);
        return w.x === cell.x && w.y === cell.y && w.z === cell.z;
      })
    );
  }
  toJSON() {
    return JSON.stringify(this.data);
  }
  // Writes the piece into the world and records it. Tells the actor when the spot is blocked.
  place(piece, actor) {
    const before = this.progress();
    const result = piece.canPlace(this);
    if (result !== "ok" || !piece.write(this)) {
      if (actor) {
        if (result !== "ok") Text.send(actor, Text.t(result === "blocked" ? Keys.MSG_BLOCKED : Keys.MSG_CANNOT_PLACE_HERE));
        Sound.to(actor, Sounds.DENIED);
      }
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
    if (piece === this.layout.stake) return this.cancel(actor);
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
    this.layout.stake.erase(this);
    this.layout.stake.dropReturns(this);
    const dim = this.dimension();
    if (dim) Sound.at(dim, this.frame.point(this.layout.stake.center), Sounds.PLACE_WOOD);
    store.remove(this.data.id);
    if (actor) Text.send(actor, Text.t(Keys.MSG_PLAN_RETURNED));
  }
  // Debug: erase every placed piece and forget the build. Also sweeps any addon block left in the build's
  // cells and the tent entity, so a build that lost track of its pieces still comes out clean.
  destroy() {
    for (const p of [...this.layout.pieces].reverse()) if (this.isPlaced(p.id)) p.erase(this);
    this.layout.tent?.erase(this);
    const dim = this.dimension();
    if (dim) {
      for (const c of this.layout.pieces.flatMap((p) => p.cells)) {
        const block = Safe.block(dim, this.frame.cell(c));
        if (block?.typeId.startsWith("scoutcamp:")) Safe.guarded("destroy.sweep", () => block.setType("minecraft:air"));
      }
    }
    store.remove(this.data.id);
  }
  // Compares the saved state with the world. Holes and ladders are counted from the world; other missing
  // pieces (explosions, pistons, water, /fill: anything that bypasses the player) are given up as lost and
  // the players near are told. Unreadable cells leave the build untouched.
  syncWithWorld(actor) {
    const before = this.progress();
    let changed = false;
    const lost = [];
    for (const piece of this.layout.pieces) {
      if (!piece.countedFromWorld && !this.isPlaced(piece.id)) continue;
      if (piece === this.layout.stake && this.data.complete) continue;
      const intact = piece.isIntact(this);
      if (intact === void 0) continue;
      if (piece.countedFromWorld) {
        if (this.setPlaced(piece.id, intact)) changed = true;
      } else if (!intact && this.isPlaced(piece.id)) {
        if (piece === this.layout.stake && piece.canPlace(this) === "ok" && piece.write(this)) continue;
        if (piece === this.layout.tent) piece.erase(this);
        this.setPlaced(piece.id, false);
        lost.push(piece);
        changed = true;
      }
    }
    if (this.placedSet.size === 0 || !this.isPlaced(this.layout.stake.id) && !this.data.complete) {
      this.layout.stake.dropReturns(this);
      store.remove(this.data.id);
      return true;
    }
    if (lost.length > 0) hud.announceLost(this, lost);
    if (!changed) return false;
    const after = this.progress();
    const dim = this.dimension();
    if (actor && dim && after.step === before.step && after.done > before.done) Sound.at(dim, actor.location, this.layout.ofStep(after.step)[0]?.sound ?? Sounds.PLACE_WOOD);
    this.afterChange(before, actor);
    return true;
  }
  // Debug "skip": every pending piece of the current step goes in, no materials needed
  forceStep(operator) {
    const before = this.progress();
    if (before.step > this.layout.stepCount) return 0;
    let n = 0;
    for (const piece of this.pendingPieces(before.step)) {
      if (!piece.force(this)) continue;
      this.setPlaced(piece.id, true);
      n++;
    }
    this.afterChange(before, operator);
    return n;
  }
  // Shared epilogue after any change: keep the complete flag honest, persist, tell the players, and the first
  // time it is finished write it in the owner's Golden Book
  afterChange(before, actor) {
    const justFinished = !this.data.complete && this.progress().step > this.layout.stepCount;
    this.data.complete = this.progress().step > this.layout.stepCount;
    if (justFinished && !this.data.recorded) this.data.recorded = progress.recordFinished(this.data.owner, this.layout);
    store.save(this);
    if (justFinished) hud.announceFinished(this, actor);
    else hud.announceChange(this, before, actor);
  }
};

// src/store.ts
var Store = class _Store {
  builds = /* @__PURE__ */ new Map();
  cellIndex = /* @__PURE__ */ new Map();
  // world cell → ids of the builds with a piece there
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
      const build = typeof raw === "string" ? _Store.parse(Safe.json(raw)) : void 0;
      if (build) this.index(build);
      else {
        console.warn(`[scoutcamp] build ${id} is corrupt; discarded`);
        Safe.setWorldProperty(Props.BUILD_PREFIX + id, void 0);
      }
    }
    this.saveIds();
  }
  // Validates saved JSON field by field; undefined when anything is off
  static parse(raw) {
    if (!Safe.isRecord(raw)) return void 0;
    const { id, dimension, origin, facing, owner, placed, complete, recorded, tentEntity } = raw;
    const layout = Layouts.byId(typeof raw.layout === "string" ? raw.layout : Layouts.first.id);
    if (!layout || typeof id !== "string" || typeof dimension !== "string" || typeof owner !== "string") return void 0;
    if (!Safe.isRecord(origin) || !Safe.isInt(origin.x) || !Safe.isInt(origin.y) || !Safe.isInt(origin.z)) return void 0;
    if (!Frame.isFacing(facing) || !Safe.isStringArray(placed) || typeof complete !== "boolean") return void 0;
    if (tentEntity !== void 0 && typeof tentEntity !== "string") return void 0;
    if (recorded !== void 0 && typeof recorded !== "boolean") return void 0;
    const data = {
      id,
      layout: layout.id,
      dimension,
      origin: { x: origin.x, y: origin.y, z: origin.z },
      facing,
      owner,
      placed: placed.filter((p) => layout.byId(p)),
      complete
    };
    if (tentEntity !== void 0) data.tentEntity = tentEntity;
    if (recorded !== void 0) data.recorded = recorded;
    return new Build(data, layout);
  }
  all() {
    return [...this.builds.values()];
  }
  get(id) {
    return this.builds.get(id);
  }
  create(layout, dimensionId, frame, ownerId) {
    const n = Safe.worldProperty(Props.NEXT_ID);
    const id = `b${Safe.isInt(n) ? n : 1}`;
    Safe.setWorldProperty(Props.NEXT_ID, (Safe.isInt(n) ? n : 1) + 1);
    const build = new Build(
      { id, layout: layout.id, dimension: dimensionId, origin: frame.origin, facing: frame.facing, owner: ownerId, placed: [], complete: false },
      layout
    );
    this.index(build);
    this.save(build);
    this.saveIds();
    return build;
  }
  remove(id) {
    const build = this.builds.get(id);
    if (!build) return;
    this.builds.delete(id);
    for (const key of this.cellKeys(build)) {
      const set = this.cellIndex.get(key);
      set?.delete(id);
      if (set?.size === 0) this.cellIndex.delete(key);
    }
    Safe.setWorldProperty(Props.BUILD_PREFIX + id, void 0);
    this.saveIds();
  }
  save(build) {
    if (this.builds.has(build.data.id)) Safe.setWorldProperty(Props.BUILD_PREFIX + build.data.id, build.toJSON());
  }
  buildsAt(dimensionId, cell) {
    return [...this.cellIndex.get(Vec.key(dimensionId, cell)) ?? []].flatMap((id) => this.builds.get(id) ?? []);
  }
  unfinishedOf(playerId) {
    return this.all().find((b) => b.data.owner === playerId && !b.data.complete);
  }
  // Nearest build (any owner) to a point in a dimension, optionally only unfinished ones
  nearest(dimensionId, point, maxDistance, unfinishedOnly) {
    let best;
    let bestD = maxDistance;
    for (const b of this.builds.values()) {
      if (b.data.dimension !== dimensionId || unfinishedOnly && b.data.complete) continue;
      const d = Vec.distance(b.frame.platformCenter(1), point);
      if (d > bestD) continue;
      bestD = d;
      best = b;
    }
    return best;
  }
  index(build) {
    this.builds.set(build.data.id, build);
    for (const key of this.cellKeys(build)) {
      if (!this.cellIndex.has(key)) this.cellIndex.set(key, /* @__PURE__ */ new Set());
      this.cellIndex.get(key)?.add(build.data.id);
    }
  }
  cellKeys(build) {
    return build.layout.pieces.flatMap((p) => p.cells.map((c) => Vec.key(build.data.dimension, build.frame.cell(c))));
  }
  saveIds() {
    Safe.setWorldProperty(Props.BUILD_IDS, JSON.stringify([...this.builds.keys()]));
  }
};
var store = new Store();

// src/systems/book.ts
import { world as world4 } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
var Book = class {
  // The Builder hands over the use of the book item; here only the owners who missed their entry are caught up
  start() {
    world4.afterEvents.playerSpawn.subscribe((ev) => ev.initialSpawn && Safe.guarded("book.catchUp", () => progress.catchUp(ev.player)));
  }
  open(player) {
    const book2 = progress.of(player.id);
    const lines = [Text.t(Keys.BOOK_INTRO)];
    for (const layout of Layouts.all) {
      const unlockedBy = Layouts.all[Layouts.all.indexOf(layout) - 1];
      lines.push(
        book2.unlocked.includes(layout.id) || !unlockedBy ? Text.t(Keys.BOOK_PROGRESS, Text.t(Keys.LAYOUT_NAME(layout.id)), String(book2.finished[layout.id] ?? 0)) : Text.t(Keys.BOOK_LOCKED, Text.t(Keys.LAYOUT_NAME(layout.id)), Text.t(Keys.LAYOUT_NAME(unlockedBy.id)))
      );
    }
    const current = store.unfinishedOf(player.id);
    if (current) {
      const p = current.progress();
      lines.push(
        Text.t(Keys.BOOK_CURRENT, Text.t(Keys.LAYOUT_NAME(current.layout.id)), `${p.step}/${current.layout.stepCount}`, Text.t(Keys.STEP_NAME(current.layout.id, p.step)))
      );
    }
    const form = new ActionFormData().title(Text.t(Keys.BOOK_TITLE)).body(Text.lines(...lines));
    for (const layout of Layouts.all) form.button(Text.t(Keys.BOOK_HOW_TO, Text.t(Keys.LAYOUT_NAME(layout.id))));
    form.button(Text.t(Keys.BOOK_CLOSE));
    const playerId = player.id;
    form.show(player).then((r) => {
      const layout = r.selection === void 0 ? void 0 : Layouts.all[r.selection];
      const p = Safe.player(playerId);
      if (layout && p) this.chapter(p, layout);
    }).catch((e) => console.warn(`[scoutcamp] book: ${String(e)}`));
  }
  // One construction: its steps in order, then the full bill of materials with recipes
  chapter(player, layout) {
    const lines = [];
    for (let step = 1; step <= layout.stepCount; step++) {
      const item = layout.stepItem(step);
      const name = Text.t(Keys.STEP_NAME(layout.id, step));
      lines.push(item ? Text.t(Keys.BOOK_STEP, String(step), name, Text.itemName(item)) : Text.t(Keys.BOOK_STEP_WORLD, String(step), name));
    }
    lines.push({ text: "" }, Text.t(Keys.BOOK_MATERIALS));
    for (const [item, amount] of layout.materials()) lines.push(Text.t(Keys.BOOK_MATERIAL, String(amount), Text.itemName(item), Text.recipeOf(item)));
    const playerId = player.id;
    new ActionFormData().title(Text.t(Keys.LAYOUT_NAME(layout.id))).body(Text.lines(...lines)).button(Text.t(Keys.BOOK_BACK)).show(player).then((r) => {
      const p = Safe.player(playerId);
      if (r.selection === 0 && p) this.open(p);
    }).catch((e) => console.warn(`[scoutcamp] book chapter: ${String(e)}`));
  }
};
var book = new Book();

// src/systems/breaking.ts
import { world as world5 } from "@minecraft/server";
var Breaking = class {
  start() {
    world5.beforeEvents.playerBreakBlock.subscribe((ev) => Safe.guarded("breaking.before", () => void (this.onBreak(ev.block, ev.player) && (ev.cancel = true))));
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
          Sound.to(p, Sounds.DENIED);
        });
      } else {
        Safe.defer("breaking.remove", () => {
          const current = store.get(build.data.id);
          if (current?.isPlaced(piece.id)) current.remove(piece, Safe.player(playerId));
        });
      }
      return true;
    }
    return false;
  }
  // The highest step at that cell; between the two boards of a row, the half under the aim
  pieceToRemove(build, here, player) {
    const top = Math.max(...here.map((p) => p.effectiveStep));
    const candidates = here.filter((p) => p.effectiveStep === top);
    const boards = candidates.filter((p) => p instanceof BoardPiece);
    if (boards.length < 2) return candidates[0];
    try {
      const hit = player.getBlockFromViewDirection({ maxDistance: 8 });
      if (hit) {
        const local = build.frame.localOf({ x: hit.block.x + hit.faceLocation.x, y: hit.block.y + hit.faceLocation.y, z: hit.block.z + hit.faceLocation.z });
        return boards.find((b) => b.half === (local.v - Math.floor(local.v) < 0.5 ? "a" : "b")) ?? boards[0];
      }
    } catch {
    }
    return boards[boards.length - 1];
  }
};
var breaking = new Breaking();

// src/systems/builder.ts
import { system as system5, world as world7 } from "@minecraft/server";

// src/helpers/inventory.ts
var Inventory = class _Inventory {
  static count(player, itemId) {
    const container = Safe.inventory(player);
    if (!container) return 0;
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
    if (!container || _Inventory.count(player, itemId) < amount) return false;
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
    if (held.amount <= 1) return Safe.setMainhand(player, void 0);
    held.amount -= 1;
    return Safe.setMainhand(player, held);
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
import { system as system4, world as world6 } from "@minecraft/server";

// src/systems/site_validator.ts
import { LiquidType as LiquidType2 } from "@minecraft/server";
var SiteValidator = class _SiteValidator {
  static REASON_ORDER = ["quota", "height", "unreadable", "uneven", "undiggable", "blocked", "overlap"];
  static DIGGABLE = /* @__PURE__ */ new Set([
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
  // Cheap checks first; every bad cell is collected for the red outlines
  validate(frame, dimension, player) {
    const { volume, footprint, stake, ladder, corners } = frame.dims;
    const reasons = /* @__PURE__ */ new Set();
    const badCells = [];
    if (player && store.unfinishedOf(player.id)) reasons.add("quota");
    const box = frame.volumeBox();
    if (!Safe.inHeightRange(dimension, box.min.y) || !Safe.inHeightRange(dimension, box.max.y)) return { ok: false, reason: "height", badCells };
    const cells = /* @__PURE__ */ new Map();
    for (let u = volume.uMin; u <= volume.uMax; u++)
      for (let v = volume.vMin; v <= volume.vMax; v++)
        for (let y = volume.yMin; y <= volume.yMax; y++) {
          const b = Safe.block(dimension, frame.cell({ u, v, y }));
          if (b) cells.set(`${u}|${v}|${y}`, b);
          else reasons.add("unreadable");
        }
    const at = (c) => cells.get(`${c.u}|${c.v}|${c.y}`);
    const flag = (reason2, c) => {
      reasons.add(reason2);
      badCells.push(frame.cell(c));
    };
    const groundCells = [
      { u: stake.u, v: stake.v, y: -1 },
      { u: ladder.u, v: ladder.v, y: -1 }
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
    for (let u = volume.uMin; u <= volume.uMax; u++)
      for (let v = volume.vMin; v <= volume.vMax; v++) for (let y = 0; y <= volume.yMax; y++) if (at({ u, v, y })?.isAir === false) flag("blocked", { u, v, y });
    if (store.all().some((other) => other.data.dimension === dimension.id && Vec.boxesOverlap(box, other.frame.volumeBox()))) reasons.add("overlap");
    const reason = _SiteValidator.REASON_ORDER.find((r) => reasons.has(r));
    return reason ? { ok: false, reason, badCells } : { ok: true, badCells };
  }
  // Plants, snow layers and torches are not ground
  isSolidGround(block) {
    try {
      return !block.isAir && !block.isLiquid && !block.canBeDestroyedByLiquidSpread(LiquidType2.Water);
    } catch {
      return false;
    }
  }
  isDiggable(block) {
    try {
      if (block.typeId === "minecraft:bedrock" || block.typeId.startsWith("scoutcamp:")) return false;
      return _SiteValidator.DIGGABLE.has(block.typeId) || ["dirt", "sand", "gravel", "grass"].some((tag) => block.hasTag(tag));
    } catch {
      return false;
    }
  }
};

// src/systems/preview.ts
var Preview = class {
  validator = new SiteValidator();
  cache = /* @__PURE__ */ new Map();
  // player id -> last validation
  start() {
    system4.runInterval(() => Safe.guarded("preview.tick", () => this.tick()), 4);
  }
  // Where the stake would go for what the player is looking at (up to 8 blocks): the air block above the targeted block
  candidateFrame(player, layout) {
    try {
      const hit = player.getBlockFromViewDirection({ maxDistance: 8, includeLiquidBlocks: false, includePassableBlocks: false });
      return hit && new Frame({ x: hit.block.x, y: hit.block.y + 1, z: hit.block.z }, Frame.facingFromYaw(player.getRotation().y), layout.dims);
    } catch {
      return void 0;
    }
  }
  // The player used a plan: validate again from scratch and stake if the site is good
  tryStake(player, layout) {
    const frame = this.candidateFrame(player, layout);
    if (!frame) return this.refuse(player, "no_target");
    const check = this.validator.validate(frame, player.dimension, player);
    if (!check.ok) return this.refuse(player, check.reason ?? "blocked");
    const build = store.create(layout, player.dimension.id, frame, player.id);
    if (!build.place(build.layout.stake, player)) return store.remove(build.data.id);
    Inventory.consumeHeld(player, layout.planItem);
    Text.send(player, Text.t(Keys.MSG_STAKED));
  }
  refuse(player, reason) {
    Text.send(player, Text.t(Keys.BAR_PREVIEW_BAD, Text.t(Keys.REASON(reason))));
    Sound.to(player, Sounds.DENIED);
  }
  tick() {
    for (const player of world6.getAllPlayers()) {
      const layout = player.isValid ? Layouts.byPlan(Safe.mainhand(player)?.typeId ?? "") : void 0;
      if (layout) this.showFor(player, layout);
      else this.cache.delete(player.id);
    }
  }
  // The 175 block reads of a validation are only repeated when the spot moved or a second passed
  checkCached(player, frame) {
    const spot = `${frame.origin.x}|${frame.origin.y}|${frame.origin.z}|${frame.facing}`;
    const last = this.cache.get(player.id);
    if (last && last.spot === spot && system4.currentTick - last.tick < 20) return last.check;
    const check = this.validator.validate(frame, player.dimension, player);
    this.cache.set(player.id, { spot, check, tick: system4.currentTick });
    return check;
  }
  showFor(player, layout) {
    const frame = this.candidateFrame(player, layout);
    if (!frame) return Text.actionBar(player, Text.t(Keys.BAR_STEP(layout.id, 1)));
    const check = this.checkCached(player, frame);
    Text.actionBar(player, check.ok ? Text.t(Keys.BAR_PREVIEW_OK) : Text.t(Keys.BAR_PREVIEW_BAD, Text.t(Keys.REASON(check.reason ?? "blocked"))));
    if (system4.currentTick % 20 >= 4) return;
    const color = check.ok ? Particles.GREEN : Particles.RED;
    const { volume, footprint, stake } = frame.dims;
    hud.drawBox(player, frame.worldBox({ uMin: volume.uMin, uMax: volume.uMax + 1, vMin: volume.vMin, vMax: volume.vMax + 1, yMin: 0.02, yMax: 0.02 }), color);
    hud.drawBox(player, frame.worldBox({ uMin: footprint.uMin, uMax: footprint.uMax + 1, vMin: footprint.vMin, vMax: footprint.vMax + 1, yMin: 0.02, yMax: 0.02 }), color);
    hud.drawBox(player, frame.worldBox({ uMin: stake.u + 0.3, uMax: stake.u + 0.7, vMin: stake.v + 0.3, vMax: stake.v + 0.7, yMin: 0, yMax: 0.8 }), color);
    for (const cell of check.badCells.slice(0, 12)) hud.drawBox(player, { min: cell, max: { x: cell.x + 1, y: cell.y + 1, z: cell.z + 1 } }, Particles.RED);
  }
};
var preview = new Preview();

// src/systems/builder.ts
var Builder = class {
  lastUseTick = /* @__PURE__ */ new Map();
  audits = 0;
  start() {
    world7.afterEvents.itemUse.subscribe((ev) => Safe.guarded("builder.itemUse", () => ev.source.isValid && this.handleUse(ev.source, ev.itemStack)));
    world7.afterEvents.playerInteractWithBlock.subscribe((ev) => {
      Safe.guarded("builder.interactBlock", () => {
        if (!ev.player.isValid) return;
        if (ev.beforeItemStack) this.handleUse(ev.player, ev.beforeItemStack);
        else if (ev.block.typeId === Blocks.STAKE) this.showStatus(ev.player, ev.block);
      });
    });
    world7.afterEvents.playerBreakBlock.subscribe((ev) => Safe.guarded("builder.afterBreak", () => this.syncAt(ev.block, ev.player)));
    world7.afterEvents.playerPlaceBlock.subscribe((ev) => Safe.guarded("builder.afterPlace", () => this.syncAt(ev.block, ev.player)));
    world7.beforeEvents.explosion.subscribe(
      (ev) => Safe.guarded("builder.explosion", () => ev.setImpactedBlocks(ev.getImpactedBlocks().filter((b) => !b.typeId.startsWith("scoutcamp:"))))
    );
    world7.afterEvents.pistonActivate.subscribe(
      (ev) => Safe.guarded("builder.piston", () => [ev.block.location, ...ev.piston.getAttachedBlocksLocations()].forEach((at) => this.syncCell(ev.dimension, at)))
    );
    system5.runInterval(() => Safe.guarded("builder.audit", () => this.audit()), 40);
  }
  syncAt(block, player) {
    this.syncCell(block.dimension, block.location, player);
  }
  syncCell(dimension, at, player) {
    for (const build of store.buildsAt(dimension.id, Vec.floor(at)))
      system5.run(() => Safe.guarded("builder.sync", () => void build.syncWithWorld(player?.isValid ? player : void 0)));
  }
  // Water, /fill and whatever else leaves no event: builds with players near are compared with the world every
  // 2 s while in progress and every 20 s once finished
  audit() {
    this.audits++;
    for (const build of store.all()) if ((!build.data.complete || this.audits % 10 === 0) && hud.playersNear(build, 48).length > 0) build.syncWithWorld();
  }
  nearestBuild(player) {
    return store.nearest(player.dimension.id, player.location, 14, true);
  }
  // Both itemUse (air) and playerInteractWithBlock (block) can fire for one click: handle the first only
  handleUse(player, item) {
    if (!item.typeId.startsWith("scoutcamp:") || this.lastUseTick.get(player.id) === system5.currentTick) return;
    this.lastUseTick.set(player.id, system5.currentTick);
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
    const candidates = pending.filter((p) => !(p instanceof NailPiece) || build.isPlaced(p.boardId)).slice(0, pending[0]?.sequential ? 1 : void 0);
    const piece = candidates[0]?.needsAim === false ? candidates[0] : this.pickByAim(player, build, candidates);
    if (!piece) return this.refuse(player, Text.t(Keys.MSG_TOO_FAR));
    this.placeWithMaterials(build, piece, player);
  }
  refuse(player, why) {
    Text.send(player, why);
    Sound.to(player, Sounds.DENIED);
  }
  placeWithMaterials(build, piece, player) {
    if (!build.place(piece, player)) return;
    switch (piece.consumes) {
      case void 0:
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
  pickByAim(player, build, candidates) {
    let head;
    let dir;
    let maxD = 6;
    try {
      head = player.getHeadLocation();
      dir = player.getViewDirection();
      const hit = player.getBlockFromViewDirection({ maxDistance: 6, includePassableBlocks: false, includeLiquidBlocks: false });
      if (hit)
        maxD = Math.min(maxD, Vec.distance(head, { x: hit.block.x + hit.faceLocation.x, y: hit.block.y + hit.faceLocation.y, z: hit.block.z + hit.faceLocation.z }) + 0.75);
    } catch {
      return void 0;
    }
    let best;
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
  showStatus(player, stakeBlock) {
    const build = store.buildsAt(stakeBlock.dimension.id, stakeBlock.location)[0];
    if (!build) return;
    const p = build.progress();
    if (p.step > build.layout.stepCount) return Text.send(player, Text.t(Keys.BAR_DONE(build.layout.id)));
    Text.send(player, Text.t(Keys.MSG_STATUS, `${p.step}/${build.layout.stepCount}`, Text.t(Keys.STEP_NAME(build.layout.id, p.step)), `${p.done}/${p.total}`));
    const need = build.layout.stepItem(p.step);
    if (!need) return;
    Text.send(player, Text.t(Keys.MSG_STATUS_NEED, Text.itemName(need), Text.recipeOf(need)));
    if (need === Items.HAMMER) Text.send(player, Text.t(Keys.MSG_STATUS_NEED, Text.itemName(Items.NAIL), Text.recipeOf(Items.NAIL)));
  }
};
var builder = new Builder();

// src/systems/camp_zone.ts
import { EntityInitializationCause, world as world8 } from "@minecraft/server";
var CampZone = class {
  start() {
    world8.afterEvents.entitySpawn.subscribe(
      (ev) => Safe.guarded("campZone.spawn", () => ev.cause === EntityInitializationCause.Spawned && this.isHostile(ev.entity) && this.inCamp(ev.entity) && ev.entity.remove())
    );
  }
  isHostile(entity) {
    try {
      return entity.isValid && entity.getComponent("minecraft:type_family")?.hasTypeFamily("monster") === true;
    } catch {
      return false;
    }
  }
  inCamp(entity) {
    try {
      const at = entity.location;
      return store.all().some((b) => b.data.complete && b.data.dimension === entity.dimension.id && Vec.distance(b.frame.platformCenter(1), at) <= b.layout.dims.mobFreeRadius);
    } catch {
      return false;
    }
  }
};
var campZone = new CampZone();

// src/systems/debug.ts
import { ItemStack as ItemStack4, PlayerPermissionLevel, system as system6 } from "@minecraft/server";
var Debug = class {
  start() {
    system6.afterEvents.scriptEventReceive.subscribe(
      (ev) => {
        Safe.guarded("debug.command", () => {
          const player = ev.sourceEntity?.typeId === "minecraft:player" ? ev.sourceEntity : void 0;
          if (!player?.isValid) return console.warn("[scoutcamp] scriptevent needs a player source");
          if (player.playerPermissionLevel < PlayerPermissionLevel.Operator) return Text.send(player, Text.t(Keys.DEBUG_NO_PERMISSION));
          this.run(ev.id, ev.message.trim(), player);
        });
      },
      { namespaces: ["scoutcamp"] }
    );
  }
  run(command, message, player) {
    const build = store.nearest(player.dimension.id, player.location, 32, command === ScriptEvents.SKIP);
    const layout = Layouts.byId(message) ?? Layouts.first;
    switch (command) {
      case ScriptEvents.KIT:
        return this.kit(player, layout);
      case ScriptEvents.PLAN:
        this.give(player, layout.planItem, 1);
        return Text.send(player, Text.t(Keys.DEBUG_PLAN));
      case ScriptEvents.SKIP:
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        build.forceStep(player);
        return Text.send(player, Text.t(Keys.DEBUG_SKIPPED));
      case ScriptEvents.RESET:
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        build.destroy();
        return Text.send(player, Text.t(Keys.DEBUG_RESET));
      case ScriptEvents.STATUS: {
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        const p = build.progress();
        return Text.send(player, Text.t(Keys.DEBUG_STATUS, `step ${p.step} (${p.done}/${p.total}) ${build.toJSON()}`));
      }
      default:
        return;
    }
  }
  give(player, itemId, amount) {
    const inv = Safe.inventory(player);
    if (!inv) return;
    try {
      for (let left = amount; left > 0; left -= 64) {
        const rest = inv.addItem(new ItemStack4(itemId, Math.min(left, 64)));
        if (rest) player.dimension.spawnItem(rest, player.location);
      }
    } catch (e) {
      console.warn(`[scoutcamp] give ${itemId}: ${String(e)}`);
    }
  }
  // The plan, the book and every material of one construction; the long logs lie on the ground around the player
  kit(player, layout) {
    this.give(player, layout.planItem, 1);
    this.give(player, Items.GOLDEN_BOOK, 1);
    this.give(player, "minecraft:iron_shovel", 1);
    const logs = layout.materials().get(Items.LONG_LOG) ?? 0;
    for (const [id, n] of layout.materials()) if (id !== Items.LONG_LOG) this.give(player, id, n);
    for (let i = 0; i < logs; i++) {
      const a = i / logs * Math.PI * 2;
      carry.spawnGroundLog(
        player.dimension,
        { x: player.location.x + Math.cos(a) * 2.5, y: player.location.y + 0.5, z: player.location.z + Math.sin(a) * 2.5 },
        a * 180 / Math.PI
      );
    }
    Text.send(player, Text.t(Keys.DEBUG_KIT));
  }
};
var debug = new Debug();

// src/systems/takedown.ts
import { world as world9 } from "@minecraft/server";
var Takedown = class {
  start() {
    world9.afterEvents.entityHitEntity.subscribe((ev) => {
      Safe.guarded("takedown.hit", () => {
        if (!ev.hitEntity.isValid || !Entities.isTent(ev.hitEntity.typeId)) return;
        const build = store.all().find((b) => b.data.tentEntity === ev.hitEntity.id);
        if (!build?.layout.tent) return ev.hitEntity.remove();
        build.remove(build.layout.tent, ev.damagingEntity.typeId === "minecraft:player" ? ev.damagingEntity : void 0);
      });
    });
  }
};
var takedown = new Takedown();

// src/main.ts
var ScoutcampAddon = class {
  started = false;
  start() {
    world10.afterEvents.worldLoad.subscribe(() => this.startSystems());
    world10.afterEvents.playerSpawn.subscribe((ev) => {
      if (ev.initialSpawn) this.welcome(ev.player.id);
    });
  }
  startSystems() {
    if (this.started) return;
    this.started = true;
    Safe.guarded("store.load", () => store.load());
    for (const [name, sys] of Object.entries({ carry, builder, preview, hud, breaking, takedown, campZone, book, debug })) Safe.guarded(`${name}.start`, () => sys.start());
    console.log("[scoutcamp] started");
  }
  // First visit: the Golden Book, the plan of the first construction and the welcome message
  welcome(playerId) {
    system7.runTimeout(() => {
      Safe.guarded("welcome", () => {
        const player = Safe.player(playerId);
        if (!player || player.getDynamicProperty(Props.PLAYER_GOT_PLAN) === true) return;
        const inv = Safe.inventory(player);
        if (!inv) return;
        for (const id of [Items.GOLDEN_BOOK, Layouts.first.planItem]) {
          const rest = inv.addItem(new ItemStack5(id, 1));
          if (rest) player.dimension.spawnItem(rest, player.location);
        }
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
