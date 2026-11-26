// Taking the tent down: hitting the ridge removes it (the TentPiece does the placing and the entity work).
import { world, type Player } from "@minecraft/server";
import { Entities } from "../util/ids.js";
import { store } from "../domain/store.js";
import { Safe } from "../util/safe.js";

export class Tent {
  start(): void {
    world.afterEvents.entityHitEntity.subscribe((ev) => {
      Safe.guarded("tent.hit", () => {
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

export const tent = new Tent();
