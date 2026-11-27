// Taking the tent down: hitting the ridge removes it (the TentPiece does the placing and the entity work).
import { world, type Player } from "@minecraft/server";
import { Safe } from "../helpers/safe.js";
import { Entities } from "../ids.js";
import { store } from "../store.js";

export class Takedown {
  public start(): void {
    world.afterEvents.entityHitEntity.subscribe((ev) => {
      Safe.guarded("takedown.hit", () => {
        const hit = ev.hitEntity;
        if (!hit.isValid || hit.typeId !== Entities.TENT) return;
        const attacker = ev.damagingEntity;
        const actor = attacker.typeId === "minecraft:player" ? (attacker as Player) : undefined;
        const build = store.all().find((b) => b.data.tentEntity === hit.id);
        if (!build) {
          hit.remove(); // an orphan tent whose build is gone
          return;
        }
        build.remove(build.layout.tent, actor);
      });
    });
  }
}

export const takedown = new Takedown();
