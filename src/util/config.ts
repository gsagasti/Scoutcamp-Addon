// Tunable numbers. Ticks: 20 = 1 second.
export const Config = {
  // Aiming
  USE_RAY_MAX_DISTANCE: 6, // how far the aim point is searched when using an item
  PICK_MAX_DISTANCE: 3, // a pending piece must be within this distance of the aim ray
  PREVIEW_RAY_MAX_DISTANCE: 8,

  // Intervals
  PREVIEW_INTERVAL_TICKS: 4,
  HUD_INTERVAL_TICKS: 10,
  MARKS_INTERVAL_TICKS: 10,
  CARRY_INTERVAL_TICKS: 4,
  AUDIT_INTERVAL_TICKS: 40,

  // Ranges
  HUD_RANGE: 16, // action bar shows the nearest unfinished build within this distance
  MARKS_RANGE: 24, // pending pieces are outlined for players within this distance
  OUTLINE_STEP: 0.5, // distance between particles along an outline edge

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
  MAX_FLOOR_HEIGHT: 3,
} as const;
