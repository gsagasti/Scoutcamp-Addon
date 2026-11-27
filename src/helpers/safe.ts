// Defensive access to the Scripting API (spec section 2). Every world read in the addon goes through Safe.
import {
  world,
  system,
  EquipmentSlot,
  ItemStack,
  type Block,
  type Container,
  type Dimension,
  type Entity,
  type Player,
  type Vector3,
} from "@minecraft/server";

export interface CellPos {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

// Small vector and range helpers for block cells
export class Vec {
  static floor(v: Vector3): CellPos {
    return { x: Math.floor(v.x), y: Math.floor(v.y), z: Math.floor(v.z) };
  }

  static key(dimensionId: string, p: CellPos): string {
    return `${dimensionId}|${p.x}|${p.y}|${p.z}`;
  }

  static distance(a: Vector3, b: Vector3): number {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  }

  // Integers from a to b, both included
  static range(a: number, b: number): number[] {
    const out: number[] = [];
    for (let i = a; i <= b; i++) out.push(i);
    return out;
  }

  static boxesOverlap(a: { min: CellPos; max: CellPos }, b: { min: CellPos; max: CellPos }): boolean {
    return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.y <= b.max.y && a.max.y >= b.min.y && a.min.z <= b.max.z && a.max.z >= b.min.z;
  }
}

export class Safe {
  // Runs fn and logs instead of throwing. Used around every event handler and interval body.
  static guarded(label: string, fn: () => void): void {
    try {
      fn();
    } catch (e) {
      console.warn(`[scoutcamp] ${label}: ${String(e)}`);
    }
  }

  // Defers a world change out of a before-event (read-only) context
  static defer(label: string, fn: () => void): void {
    system.run(() => Safe.guarded(label, fn));
  }

  static dimension(id: string): Dimension | undefined {
    try {
      return world.getDimension(id);
    } catch {
      return undefined;
    }
  }

  static inHeightRange(dimension: Dimension, y: number): boolean {
    try {
      const r = dimension.heightRange;
      return y >= r.min && y < r.max;
    } catch {
      return false;
    }
  }

  // undefined when the chunk is not loaded, the position is out of the world or the API throws
  static block(dimension: Dimension, pos: Vector3): Block | undefined {
    try {
      if (!Safe.inHeightRange(dimension, Math.floor(pos.y))) return undefined;
      const block = dimension.getBlock(pos);
      return block && block.isValid ? block : undefined;
    } catch {
      return undefined;
    }
  }

  // A player by id, only while they are still in the world
  static player(id: string): Player | undefined {
    try {
      for (const p of world.getAllPlayers()) if (p.id === id && p.isValid) return p;
    } catch {
      // ignore
    }
    return undefined;
  }

  static entity(id: string): Entity | undefined {
    try {
      const e = world.getEntity(id);
      return e && e.isValid ? e : undefined;
    } catch {
      return undefined;
    }
  }

  static inventory(player: Player): Container | undefined {
    try {
      const c = player.getComponent("minecraft:inventory")?.container;
      return c && c.isValid ? c : undefined;
    } catch {
      return undefined;
    }
  }

  static mainhand(player: Player): ItemStack | undefined {
    try {
      return player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
    } catch {
      return undefined;
    }
  }

  static setMainhand(player: Player, item: ItemStack | undefined): boolean {
    try {
      return player.getComponent("minecraft:equippable")?.setEquipment(EquipmentSlot.Mainhand, item) === true;
    } catch {
      return false;
    }
  }

  // Drops an item stack into the world
  static spawnItem(dimension: Dimension, itemId: string, amount: number, at: Vector3): boolean {
    try {
      dimension.spawnItem(new ItemStack(itemId, amount), at);
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] spawnItem ${itemId}: ${String(e)}`);
      return false;
    }
  }

  static json(text: string): unknown {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return undefined;
    }
  }

  static worldProperty(key: string): string | number | boolean | Vector3 | undefined {
    try {
      return world.getDynamicProperty(key);
    } catch {
      return undefined;
    }
  }

  static setWorldProperty(key: string, value: string | number | boolean | undefined): boolean {
    try {
      world.setDynamicProperty(key, value);
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] setDynamicProperty ${key}: ${String(e)}`);
      return false;
    }
  }

  // Shape checks for data parsed from JSON
  static isRecord(v: unknown): v is Record<string, unknown> {
    return typeof v === "object" && v !== null && !Array.isArray(v);
  }

  static isInt(v: unknown): v is number {
    return typeof v === "number" && Number.isInteger(v);
  }

  static isStringArray(v: unknown): v is string[] {
    return Array.isArray(v) && v.every((x) => typeof x === "string");
  }
}
