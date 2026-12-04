// Hitting the tent takes it down (the TentPiece does the entity work)
import { world, type Player } from "@minecraft/server";
import { Safe } from "@/helpers/safe";
import { Entities } from "@/ids";
import { store } from "@/store";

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
    // A tent removed any other way (/kill) is put back at once; taking it down by hand forgets its id first
    world.beforeEvents.entityRemove.subscribe((ev) => {
      Safe.guarded("takedown.removed", () => {
        if (!Entities.isTent(ev.removedEntity.typeId)) return;
        const entityId = ev.removedEntity.id;
        Safe.defer("takedown.restore", () => void store.all().find((b) => b.data.tentEntity === entityId)?.syncWithWorld());
      });
    });
  }
}

export const takedown = new Takedown();
