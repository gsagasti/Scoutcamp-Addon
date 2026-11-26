// The tent entity (spec section 11): placed on the finished platform, removed by hitting its ridge.
import { world, type Player } from "@minecraft/server";
import { pieces } from "./build.js";
import { Entities, Items, Sounds } from "./ids.js";
import { FLOOR_HEIGHT, pieceById, yawOfFacing } from "./layout.js";
import { canPlace, erasePiece, spawnItemAt, writePiece } from "./pieces.js";
import { playSoundAt } from "./sound.js";
import { getValidEntity, guarded, safeGetBlock } from "./safe.js";
import { playersNear } from "./hud.js";
import { store, type Build } from "./store.js";
import { Keys, sendMessage, showTitle, t } from "./text.js";

const TENT_HEIGHT = 3; // ridge above the floor, in blocks

export function tentIsIntact(build: Build): boolean {
  const id = build.data.tentEntity;
  if (!id) return false;
  const e = getValidEntity(id);
  return e !== undefined && e.typeId === Entities.TENT;
}

// Spawns the tent centred on the platform at ridge height, oriented like the build. Marks the build complete.
export function placeTent(build: Build, actor?: Player): boolean {
  const dim = build.dimension();
  const piece = pieceById("tent");
  if (!dim || !piece) return false;
  const at = build.frame.platformCenter(FLOOR_HEIGHT + TENT_HEIGHT);
  if (!safeGetBlock(dim, at)) return false;
  if (build.data.tentEntity && tentIsIntact(build)) return false;
  // The ridge runs along u so the open ends face the ladder side: the model's ridge is along its z axis,
  // which the build's forward yaw would align with v, hence the extra 90 degrees.
  const yaw = yawOfFacing(build.data.facing) + 90;
  try {
    const entity = dim.spawnEntity(Entities.TENT, at, { initialRotation: yaw });
    entity.setRotation({ x: 0, y: yaw });
    build.data.tentEntity = entity.id;
  } catch (e) {
    console.warn(`[scoutcamp] spawn tent: ${String(e)}`);
    return false;
  }
  build.setPlaced(piece.id, true);
  build.data.complete = true;
  store.save(build);
  // The stake has done its job: it disappears from the ground while the tent stands (it is still "placed")
  const stake = pieceById("stake");
  if (stake) erasePiece(build, stake);

  playSoundAt(dim, at, Sounds.TENT_DONE);
  celebrate(build);
  for (const p of playersNear(build, 24)) showTitle(p, t(Keys.TITLE_FINISHED), t(Keys.TITLE_FINISHED_SUB));
  if (actor) sendMessage(actor, t(Keys.BAR_DONE));
  return true;
}

function celebrate(build: Build): void {
  const dim = build.dimension();
  if (!dim) return;
  const c = build.frame.platformCenter(FLOOR_HEIGHT + 1);
  for (let i = 0; i < 24; i++) {
    try {
      dim.spawnParticle("minecraft:villager_happy", { x: c.x + (Math.random() - 0.5) * 4, y: c.y + Math.random() * 2.5, z: c.z + (Math.random() - 0.5) * 4 });
    } catch {
      return;
    }
  }
}

// Removes the tent entity and returns the rolled tent (or not, on reset)
export function removeTent(build: Build, returnItem: boolean, actor?: Player): void {
  const before = build.progress();
  const piece = pieceById("tent");
  const id = build.data.tentEntity;
  const entity = id ? getValidEntity(id) : undefined;
  const dim = build.dimension();
  const at = entity?.location ?? build.frame.platformCenter(FLOOR_HEIGHT + 1);
  if (entity) {
    try {
      entity.remove();
    } catch {
      // gone already
    }
  }
  build.data.tentEntity = undefined;
  if (piece) build.setPlaced(piece.id, false);
  build.data.complete = false;
  store.save(build);
  // Disassembly goes back through the steps, so the stake returns to the ground
  const stake = pieceById("stake");
  if (stake && canPlace(build, stake) === "ok") writePiece(build, stake);
  if (dim && returnItem) spawnItemAt(dim, Items.ROLLED_TENT, 1, at);
  if (actor) sendMessage(actor, t(Keys.MSG_TENT_REMOVED));
  pieces.afterChange(build, before, actor);
}

export class Tent {
  start(): void {
    world.afterEvents.entityHitEntity.subscribe((ev) => {
      guarded("tent.hit", () => {
        const hit = ev.hitEntity;
        if (!hit.isValid || hit.typeId !== Entities.TENT) return;
        const player = ev.damagingEntity;
        const actor = player.typeId === "minecraft:player" ? (player as Player) : undefined;
        const build = store.all().find((b) => b.data.tentEntity === hit.id);
        if (!build) {
          // an orphan tent (its build is gone): clean it up
          hit.remove();
          return;
        }
        removeTent(build, true, actor);
      });
    });
  }
}

export const tent = new Tent();
