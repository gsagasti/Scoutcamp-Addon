// Defensive wrappers around the Scripting API (spec section 2). Every world read goes through here.
import {
  world,
  system,
  EquipmentSlot,
  type Block,
  type Container,
  type Dimension,
  type Entity,
  type ItemStack,
  type Player,
  type Vector3,
} from "@minecraft/server";

export interface CellPos {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function floorVec(v: Vector3): CellPos {
  return { x: Math.floor(v.x), y: Math.floor(v.y), z: Math.floor(v.z) };
}

export function cellKey(dimensionId: string, p: CellPos): string {
  return `${dimensionId}|${p.x}|${p.y}|${p.z}`;
}

export function distance(a: Vector3, b: Vector3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function center(p: CellPos): Vector3 {
  return { x: p.x + 0.5, y: p.y + 0.5, z: p.z + 0.5 };
}

// Runs fn and logs instead of throwing. Used around every event handler and interval body.
export function guarded(label: string, fn: () => void): void {
  try {
    fn();
  } catch (e) {
    console.warn(`[scoutcamp] ${label}: ${String(e)}`);
  }
}

// Defers a world change out of a before-event (read-only) context.
export function defer(label: string, fn: () => void): void {
  system.run(() => guarded(label, fn));
}

export function safeGetDimension(id: string): Dimension | undefined {
  try {
    return world.getDimension(id);
  } catch {
    return undefined;
  }
}

export function inHeightRange(dimension: Dimension, y: number): boolean {
  try {
    const r = dimension.heightRange;
    return y >= r.min && y < r.max;
  } catch {
    return false;
  }
}

// undefined when the chunk is not loaded, the position is out of the world or the API throws.
export function safeGetBlock(dimension: Dimension, pos: Vector3): Block | undefined {
  try {
    if (!inHeightRange(dimension, Math.floor(pos.y))) return undefined;
    const block = dimension.getBlock(pos);
    if (!block || !block.isValid) return undefined;
    return block;
  } catch {
    return undefined;
  }
}

export function getValidPlayer(id: string): Player | undefined {
  try {
    for (const p of world.getAllPlayers()) {
      if (p.id === id && p.isValid) return p;
    }
  } catch {
    // ignore
  }
  return undefined;
}

export function getValidEntity(id: string): Entity | undefined {
  try {
    const e = world.getEntity(id);
    return e && e.isValid ? e : undefined;
  } catch {
    return undefined;
  }
}

export function safeGetInventory(player: Player): Container | undefined {
  try {
    const inv = player.getComponent("minecraft:inventory");
    const c = inv?.container;
    return c && c.isValid ? c : undefined;
  } catch {
    return undefined;
  }
}

export function safeGetMainhand(player: Player): ItemStack | undefined {
  try {
    return player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
  } catch {
    return undefined;
  }
}

export function safeSetMainhand(player: Player, item: ItemStack | undefined): boolean {
  try {
    return player.getComponent("minecraft:equippable")?.setEquipment(EquipmentSlot.Mainhand, item) === true;
  } catch {
    return false;
  }
}

export function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export function safeGetWorldProperty(key: string): string | number | boolean | Vector3 | undefined {
  try {
    return world.getDynamicProperty(key);
  } catch {
    return undefined;
  }
}

export function safeSetWorldProperty(key: string, value: string | number | boolean | undefined): boolean {
  try {
    world.setDynamicProperty(key, value);
    return true;
  } catch (e) {
    console.warn(`[scoutcamp] setDynamicProperty ${key}: ${String(e)}`);
    return false;
  }
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function isInt(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v);
}

export function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}
