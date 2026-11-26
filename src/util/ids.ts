// Every identifier shared between the scripts and the packs. Keep in sync with docs/design.md.

export const NS = "scoutcamp";

export const Blocks = {
  STAKE: "scoutcamp:plan_stake",
  POST: "scoutcamp:post",
  DECK: "scoutcamp:deck",
  LADDER: "minecraft:ladder",
} as const;

export const BlockStates = {
  PART: "scoutcamp:part", // post: "buried" | "middle"
  JOINT: "scoutcamp:joint", // deck: "none" | "vneg" | "vpos" — post tip present, notch facing the outer side in v
  BEAM: "scoutcamp:beam",
  LASHED: "scoutcamp:lashed",
  JOIST: "scoutcamp:joist", // "none" | "center" | "offset"
  PLANKS: "scoutcamp:planks", // bitmask 0..3 (1 = board A, 2 = board B)
  NAILED: "scoutcamp:nailed", // bitmask 0..3
  FACING: "scoutcamp:facing",
} as const;

export const Items = {
  PLAN: "scoutcamp:tent_plan",
  LONG_LOG: "scoutcamp:long_log",
  JOIST: "scoutcamp:joist",
  BOARD: "scoutcamp:board",
  ROPE: "scoutcamp:rope",
  NAIL: "scoutcamp:nail",
  HAMMER: "scoutcamp:hammer",
  ROLLED_TENT: "scoutcamp:rolled_tent",
  LADDER: "minecraft:ladder",
} as const;

export type AddonItemId = (typeof Items)[keyof typeof Items];

export const Entities = {
  GROUND_LOG: "scoutcamp:ground_log",
  TENT: "scoutcamp:tent",
} as const;

export const Particles = {
  WHITE: "scoutcamp:mark_white",
  GREEN: "scoutcamp:mark_green",
  RED: "scoutcamp:mark_red",
} as const;

export const Sounds = {
  PLACE_WOOD: { id: "dig.wood", pitch: 1.0 },
  PLACE_BOARD: { id: "dig.wood", pitch: 1.3 },
  LOG_HANDLE: { id: "hit.wood", pitch: 0.6 },
  LASH: { id: "leashknot.place", pitch: 1.0 },
  NAIL: { id: "random.anvil_use", pitch: 1.2 },
  STEP_DONE: { id: "random.orb", pitch: 1.0 },
  TENT_DONE: { id: "random.levelup", pitch: 1.0 },
  DENIED: { id: "random.click", pitch: 0.5 },
  TOOL_BREAK: { id: "random.break", pitch: 1.0 },
} as const satisfies Record<string, SoundSpec>;

export interface SoundSpec {
  readonly id: string;
  readonly pitch: number;
}

// Dynamic property keys
export const Props = {
  BUILD_IDS: "scoutcamp:builds",
  BUILD_PREFIX: "scoutcamp:build:",
  NEXT_ID: "scoutcamp:next_id",
  PLAYER_GOT_PLAN: "scoutcamp:got_plan",
  PLAYER_CARRY_SLOT: "scoutcamp:carry_slot",
} as const;

// /scriptevent ids
export const ScriptEvents = {
  KIT: "scoutcamp:kit",
  PLAN: "scoutcamp:plan",
  SKIP: "scoutcamp:skip",
  RESET: "scoutcamp:reset",
  STATUS: "scoutcamp:status",
} as const;
