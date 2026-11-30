// A finished tent keeps the camp calm: hostile mobs that would spawn naturally near it are removed at once.
// Mobs that walk in, spawn eggs and commands are untouched; the bed is still what sets the respawn point.
import { EntityInitializationCause, world, type Entity } from "@minecraft/server";
import { Safe } from "../helpers/safe.js";
import { Vec } from "../helpers/vec.js";
import { store } from "../store.js";

export class CampZone {
  public start(): void {
    world.afterEvents.entitySpawn.subscribe((ev) =>
      Safe.guarded("campZone.spawn", () => ev.cause === EntityInitializationCause.Spawned && this.isHostile(ev.entity) && this.inCamp(ev.entity) && ev.entity.remove()),
    );
  }

  private isHostile(entity: Entity): boolean {
    try {
      return entity.isValid && entity.getComponent("minecraft:type_family")?.hasTypeFamily("monster") === true;
    } catch {
      return false;
    }
  }

  private inCamp(entity: Entity): boolean {
    try {
      const at = entity.location;
      return store
        .all()
        .some((b) => b.data.complete && b.data.dimension === entity.dimension.id && Vec.distance(b.frame.platformCenter(1), at) <= b.layout.dims.mobFreeRadius);
    } catch {
      return false;
    }
  }
}

export const campZone = new CampZone();
