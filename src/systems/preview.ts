// Plan preview: the footprint outline while holding the plan, and staking.
import { system, world, type Player } from "@minecraft/server";
import { Inventory } from "../helpers/inventory.js";
import { Safe } from "../helpers/safe.js";
import { Sound } from "../helpers/sound.js";
import { Keys, Text } from "../helpers/text.js";
import { Particles, Sounds } from "../ids.js";
import type { Layout } from "../layouts/layout.js";
import { Layouts } from "../layouts/registry.js";
import { store } from "../store.js";
import { Frame } from "../world/frame.js";
import { hud } from "./hud.js";
import { SiteValidator, type SiteCheck } from "./site_validator.js";

export class Preview {
  private readonly validator = new SiteValidator();
  private readonly cache = new Map<string, { spot: string; check: SiteCheck; tick: number }>(); // player id -> last validation

  public start(): void {
    system.runInterval(() => Safe.guarded("preview.tick", () => this.tick()), 4);
  }

  // Where the stake would go for what the player is looking at (up to 8 blocks): the air block above the targeted block
  public candidateFrame(player: Player, layout: Layout): Frame | undefined {
    try {
      const hit = player.getBlockFromViewDirection({ maxDistance: 8, includeLiquidBlocks: false, includePassableBlocks: false });
      return hit && new Frame({ x: hit.block.x, y: hit.block.y + 1, z: hit.block.z }, Frame.facingFromYaw(player.getRotation().y), layout.dims);
    } catch {
      return undefined;
    }
  }

  // The player used a plan: validate again from scratch and stake if the site is good
  public tryStake(player: Player, layout: Layout): void {
    const frame = this.candidateFrame(player, layout);
    if (!frame) return this.refuse(player, "no_target");
    const check = this.validator.validate(frame, player.dimension, player);
    if (!check.ok) return this.refuse(player, check.reason ?? "blocked");
    const build = store.create(layout, player.dimension.id, frame, player.id);
    if (!build.place(build.layout.stake, player)) return store.remove(build.data.id);
    Inventory.consumeHeld(player, layout.planItem);
    Text.send(player, Text.t(Keys.MSG_STAKED));
  }

  private refuse(player: Player, reason: string): void {
    Text.send(player, Text.t(Keys.BAR_PREVIEW_BAD, Text.t(Keys.REASON(reason))));
    Sound.to(player, Sounds.DENIED);
  }

  private tick(): void {
    for (const player of world.getAllPlayers()) {
      const layout = player.isValid ? Layouts.byPlan(Safe.mainhand(player)?.typeId ?? "") : undefined;
      if (layout) this.showFor(player, layout);
      else this.cache.delete(player.id);
    }
  }

  // The 175 block reads of a validation are only repeated when the spot moved or a second passed
  private checkCached(player: Player, frame: Frame): SiteCheck {
    const spot = `${frame.origin.x}|${frame.origin.y}|${frame.origin.z}|${frame.facing}`;
    const last = this.cache.get(player.id);
    if (last && last.spot === spot && system.currentTick - last.tick < 20) return last.check;
    const check = this.validator.validate(frame, player.dimension, player);
    this.cache.set(player.id, { spot, check, tick: system.currentTick });
    return check;
  }

  private showFor(player: Player, layout: Layout): void {
    const frame = this.candidateFrame(player, layout);
    if (!frame) return Text.actionBar(player, Text.t(Keys.BAR_STEP(layout.id, 1)));
    const check = this.checkCached(player, frame);
    Text.actionBar(player, check.ok ? Text.t(Keys.BAR_PREVIEW_OK) : Text.t(Keys.BAR_PREVIEW_BAD, Text.t(Keys.REASON(check.reason ?? "blocked"))));
    if (system.currentTick % 20 >= 4) return; // the outline is redrawn once a second (the particles live 1.2 s); the bar every 4 ticks
    const color = check.ok ? Particles.GREEN : Particles.RED;
    const { volume, footprint, stake } = frame.dims;
    hud.drawBox(player, frame.worldBox({ uMin: volume.uMin, uMax: volume.uMax + 1, vMin: volume.vMin, vMax: volume.vMax + 1, yMin: 0.02, yMax: 0.02 }), color);
    hud.drawBox(player, frame.worldBox({ uMin: footprint.uMin, uMax: footprint.uMax + 1, vMin: footprint.vMin, vMax: footprint.vMax + 1, yMin: 0.02, yMax: 0.02 }), color);
    hud.drawBox(player, frame.worldBox({ uMin: stake.u + 0.3, uMax: stake.u + 0.7, vMin: stake.v + 0.3, vMax: stake.v + 0.7, yMin: 0, yMax: 0.8 }), color);
    for (const cell of check.badCells.slice(0, 12)) hud.drawBox(player, { min: cell, max: { x: cell.x + 1, y: cell.y + 1, z: cell.z + 1 } }, Particles.RED);
  }
}

export const preview = new Preview();
