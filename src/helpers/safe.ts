// Defensive access to the Scripting API: every world read goes through here and never throws.
import { world, system, EquipmentSlot, ItemStack, type Block, type Container, type Dimension, type Entity, type Player, type Vector3 } from "@minecraft/server";

export interface CellPos {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export class Safe {
  // Runs fn and logs instead of throwing. Wraps every event handler and interval body.
  public static guarded(label: string, fn: () => void): void {
    try {
      fn();
    } catch (e) {
      console.warn(`[scoutcamp] ${label}: ${String(e)}`);
    }
  }

  // Defers a world change out of a read-only "before" event
  public static defer(label: string, fn: () => void): void {
    system.run(() => Safe.guarded(label, fn));
  }

  public static dimension(id: string): Dimension | undefined {
    try {
      return world.getDimension(id);
    } catch {
      return undefined;
    }
  }

  public static inHeightRange(dimension: Dimension, y: number): boolean {
    try {
      return y >= dimension.heightRange.min && y < dimension.heightRange.max;
    } catch {
      return false;
    }
  }

  // undefined when the chunk is not loaded, the position is out of the world or the API throws
  public static block(dimension: Dimension, pos: Vector3): Block | undefined {
    try {
      if (!Safe.inHeightRange(dimension, Math.floor(pos.y))) return undefined;
      const block = dimension.getBlock(pos);
      return block && block.isValid ? block : undefined;
    } catch {
      return undefined;
    }
  }

  public static player(id: string): Player | undefined {
    try {
      return world.getAllPlayers().find((p) => p.id === id && p.isValid);
    } catch {
      return undefined;
    }
  }

  public static entity(id: string): Entity | undefined {
    try {
      const e = world.getEntity(id);
      return e && e.isValid ? e : undefined;
    } catch {
      return undefined;
    }
  }

  public static inventory(player: Player): Container | undefined {
    try {
      const c = player.getComponent("minecraft:inventory")?.container;
      return c && c.isValid ? c : undefined;
    } catch {
      return undefined;
    }
  }

  public static mainhand(player: Player): ItemStack | undefined {
    try {
      return player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
    } catch {
      return undefined;
    }
  }

  public static setMainhand(player: Player, item: ItemStack | undefined): boolean {
    try {
      return player.getComponent("minecraft:equippable")?.setEquipment(EquipmentSlot.Mainhand, item) === true;
    } catch {
      return false;
    }
  }

  public static spawnItem(dimension: Dimension, itemId: string, amount: number, at: Vector3): boolean {
    try {
      dimension.spawnItem(new ItemStack(itemId, amount), at);
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] spawnItem ${itemId}: ${String(e)}`);
      return false;
    }
  }

  public static playerProperty(player: Player, key: string): string | number | boolean | Vector3 | undefined {
    try {
      return player.getDynamicProperty(key);
    } catch {
      return undefined;
    }
  }

  public static setPlayerProperty(player: Player, key: string, value: string | number | boolean | undefined): boolean {
    try {
      player.setDynamicProperty(key, value);
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] player property ${key}: ${String(e)}`);
      return false;
    }
  }

  public static json(text: string): unknown {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return undefined;
    }
  }

  public static worldProperty(key: string): string | number | boolean | Vector3 | undefined {
    try {
      return world.getDynamicProperty(key);
    } catch {
      return undefined;
    }
  }

  public static setWorldProperty(key: string, value: string | number | boolean | undefined): boolean {
    try {
      world.setDynamicProperty(key, value);
      return true;
    } catch (e) {
      console.warn(`[scoutcamp] setDynamicProperty ${key}: ${String(e)}`);
      return false;
    }
  }

  public static isRecord(v: unknown): v is Record<string, unknown> {
    return typeof v === "object" && v !== null && !Array.isArray(v);
  }

  public static isInt(v: unknown): v is number {
    return typeof v === "number" && Number.isInteger(v);
  }

  public static isStringArray(v: unknown): v is string[] {
    return Array.isArray(v) && v.every((x) => typeof x === "string");
  }
}
