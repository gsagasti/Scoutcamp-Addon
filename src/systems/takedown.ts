// Hitting the tent takes it down (the TentPiece does the entity work)
import { world, type Player } from "@minecraft/server";
import { Safe } from "../helpers/safe.js";
import { Entities } from "../ids.js";
import { store } from "../store.js";

export class Takedown {
  public start(): void {
    world.afterEvents.entityHitEntity.subscribe((ev) => {
      Safe.guarded("takedown.hit", () => {
        if (!ev.hitEntity.isValid || !Entities.isTent(ev.hitEntity.typeId)) return;
        const build = store.all().find((b) => b.data.tentEntity === ev.hitEntity.id);
        if (!build?.layout.tent) return ev.hitEntity.remove(); // an orphan tent whose build is gone
        build.remove(build.layout.tent, ev.damagingEntity.typeId === "minecraft:player" ? (ev.damagingEntity as Player) : undefined);
      });
    });
  }
}

export const takedown = new Takedown();
