// Plan preview (spec section 8): site validation, the footprint outline while holding the plan, and staking.
import { system, world, type Player } from "@minecraft/server";
import { Config } from "../config.js";
import { Inventory } from "../helpers/inventory.js";
import { Safe } from "../helpers/safe.js";
import { Keys, Text } from "../helpers/text.js";
import { Items, Particles } from "../ids.js";
import type { Layout } from "../layouts/layout.js";
import { Layouts } from "../layouts/registry.js";
import { store } from "../store.js";
import { Frame } from "../world/frame.js";
import { hud } from "./hud.js";
import { SiteValidator } from "./site_validator.js";

export class Preview {
  private readonly validator = new SiteValidator();

  // The construction the plan item starts (there is one plan item for now)
  private get layout(): Layout {
    return Layouts.default;
  }

  public start(): void {
    system.runInterval(() => Safe.guarded("preview.tick", () => this.tick()), Config.PREVIEW_INTERVAL_TICKS);
  }

  // Where the stake would go for what the player is looking at: the air block above the targeted block
  public candidateFrame(player: Player): Frame | undefined {
    try {
      const hit = player.getBlockFromViewDirection({ maxDistance: Config.PREVIEW_RAY_MAX_DISTANCE, includeLiquidBlocks: false, includePassableBlocks: false });
      if (!hit) return undefined;
      const b = hit.block.location;
      return new Frame({ x: Math.floor(b.x), y: Math.floor(b.y) + 1, z: Math.floor(b.z) }, Frame.facingFromYaw(player.getRotation().y), this.layout.dims);
    } catch {
      return undefined;
    }
  }

  // The player used the plan: validate again from scratch and stake if the site is good
  public tryStake(player: Player): void {
    const frame = this.candidateFrame(player);
    if (!frame) return this.refuse(player, "no_target");
    const dim = player.dimension;
    const check = this.validator.validate(frame, dim, player);
    if (!check.ok) return this.refuse(player, check.reason ?? "blocked");

    const build = store.create(this.layout, dim.id, frame, player.id);
    if (!build.place(build.layout.stake, player)) {
      store.remove(build.id);
      return;
    }
    Inventory.consumeHeld(player, Items.PLAN);
    Text.send(player, Text.t(Keys.MSG_STAKED));
  }

  private refuse(player: Player, reason: string): void {
    Text.send(player, Text.t(Keys.BAR_PREVIEW_BAD, Text.t(Keys.REASON(reason))));
    hud.denied(player);
  }

  private tick(): void {
    for (const player of world.getAllPlayers()) {
      if (player.isValid && Safe.mainhand(player)?.typeId === Items.PLAN) this.showFor(player);
    }
  }

  private showFor(player: Player): void {
    const frame = this.candidateFrame(player);
    if (!frame) {
      Text.actionBar(player, Text.t(Keys.BAR_STEP(this.layout.id, 1)));
      return;
    }
    const check = this.validator.validate(frame, player.dimension, player);
    const color = check.ok ? Particles.GREEN : Particles.RED;
    const { volume, footprint, stake } = frame.dims;
    hud.drawBox(player, frame.worldBox({ uMin: volume.uMin, uMax: volume.uMax + 1, vMin: volume.vMin, vMax: volume.vMax + 1, yMin: 0.02, yMax: 0.02 }), color);
    hud.drawBox(player, frame.worldBox({ uMin: footprint.uMin, uMax: footprint.uMax + 1, vMin: footprint.vMin, vMax: footprint.vMax + 1, yMin: 0.02, yMax: 0.02 }), color);
    hud.drawBox(player, frame.worldBox({ uMin: stake.u + 0.3, uMax: stake.u + 0.7, vMin: stake.v + 0.3, vMax: stake.v + 0.7, yMin: 0, yMax: 0.8 }), color);
    for (const cell of check.badCells.slice(0, 12)) {
      hud.drawBox(player, { min: { x: cell.x, y: cell.y, z: cell.z }, max: { x: cell.x + 1, y: cell.y + 1, z: cell.z + 1 } }, Particles.RED);
    }
    if (check.ok) Text.actionBar(player, Text.t(Keys.BAR_PREVIEW_OK));
    else Text.actionBar(player, Text.t(Keys.BAR_PREVIEW_BAD, Text.t(Keys.REASON(check.reason ?? "blocked"))));
  }
}

export const preview = new Preview();
