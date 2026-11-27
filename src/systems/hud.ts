// Everything the player sees and hears about a build: action bar, titles, chat progress, celebration and the
// particle outlines of pending pieces.
import { system, world, type Player, type Vector3 } from "@minecraft/server";
import type { Build, StepProgress } from "../build.js";
import { Config } from "../config.js";
import { Safe } from "../helpers/safe.js";
import { Sound } from "../helpers/sound.js";
import { Keys, Text } from "../helpers/text.js";
import { Items, Particles, Sounds } from "../ids.js";
import { store } from "../store.js";

export interface Box {
  readonly min: Vector3;
  readonly max: Vector3;
}

export class Hud {
  private static readonly DONE_BAR_TICKS = 1200;
  private static readonly MAX_PARTICLES_PER_BOX = 160;
  private readonly completedAt = new Map<string, number>();

  public start(): void {
    system.runInterval(() => Safe.guarded("hud.bar", () => this.updateBars()), Config.HUD_INTERVAL_TICKS);
    system.runInterval(() => Safe.guarded("hud.marks", () => this.drawMarks()), Config.MARKS_INTERVAL_TICKS);
  }

  // ---- feedback ----

  public denied(player: Player): void {
    Sound.to(player, Sounds.DENIED);
  }

  // Action bar text for a build's progress
  public barFor(build: Build, progress: StepProgress) {
    const last = build.layout.stepCount;
    if (progress.step > last) return Text.t(Keys.BAR_DONE);
    if (progress.step === 1 || progress.step === last) return Text.t(Keys.BAR_STEP(build.layout.id, progress.step));
    return Text.t(Keys.BAR_STEP(build.layout.id, progress.step), String(progress.done)); // the lang text carries "/total"
  }

  // Called after any change of a build: step completed → sound + title for everyone near; otherwise a short
  // progress line for the player who acted
  public announceChange(build: Build, before: StepProgress, actor?: Player): void {
    const after = build.progress();
    const last = build.layout.stepCount;
    const stepName = (step: number) => Text.t(Keys.STEP_NAME(build.layout.id, step));
    if (after.step > before.step && after.step <= last) {
      const dim = build.dimension();
      if (dim) Sound.at(dim, build.frame.platformCenter(1), Sounds.STEP_DONE);
      for (const p of this.playersNear(build, Config.HUD_RANGE)) {
        Text.title(p, Text.t(Keys.TITLE_STEP_DONE, stepName(before.step)), Text.t(Keys.TITLE_NEXT, stepName(after.step)));
      }
    } else if (actor && after.step === before.step && after.done !== before.done && after.step <= last) {
      Text.send(actor, Text.t(Keys.MSG_PROGRESS, stepName(after.step), Text.counter(after.done, after.total)));
    }
  }

  // The tent went up: fanfare, particles, final title
  public announceFinished(build: Build, actor?: Player): void {
    this.completedAt.set(build.id, system.currentTick);
    const dim = build.dimension();
    const c = build.frame.platformCenter(build.layout.dims.floorHeight + 1);
    if (dim) {
      Sound.at(dim, c, Sounds.TENT_DONE);
      for (let i = 0; i < 24; i++) {
        try {
          dim.spawnParticle("minecraft:villager_happy", { x: c.x + (Math.random() - 0.5) * 4, y: c.y + Math.random() * 2.5, z: c.z + (Math.random() - 0.5) * 4 });
        } catch {
          break;
        }
      }
    }
    for (const p of this.playersNear(build, Config.MARKS_RANGE)) Text.title(p, Text.t(Keys.TITLE_FINISHED), Text.t(Keys.TITLE_FINISHED_SUB));
    if (actor) Text.send(actor, Text.t(Keys.BAR_DONE));
  }

  public playersNear(build: Build, range: number): Player[] {
    const out: Player[] = [];
    const c = build.frame.platformCenter(1);
    try {
      for (const p of world.getAllPlayers()) {
        if (!p.isValid || p.dimension.id !== build.dimensionId) continue;
        const l = p.location;
        if (Math.hypot(l.x - c.x, l.y - c.y, l.z - c.z) <= range) out.push(p);
      }
    } catch {
      // ignore
    }
    return out;
  }

  // ---- particles ----

  // Outline of an axis-aligned box drawn with particles only this player sees
  public drawBox(player: Player, box: Box, particle: string): void {
    const { min, max } = box;
    const step = Config.OUTLINE_STEP;
    const xs = this.axisPoints(min.x, max.x, step);
    const ys = this.axisPoints(min.y, max.y, step);
    const zs = this.axisPoints(min.z, max.z, step);
    const points: Vector3[] = [];
    for (const x of xs) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) points.push({ x, y, z });
    for (const y of ys) for (const x of [min.x, max.x]) for (const z of [min.z, max.z]) points.push({ x, y, z });
    for (const z of zs) for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) points.push({ x, y, z });
    const stride = Math.max(1, Math.ceil(points.length / Hud.MAX_PARTICLES_PER_BOX));
    for (let i = 0; i < points.length; i += stride) {
      const p = points[i];
      if (!p) continue;
      try {
        player.spawnParticle(particle, p);
      } catch {
        return; // unloaded or player gone
      }
    }
  }

  private axisPoints(a: number, b: number, step: number): number[] {
    const out: number[] = [];
    const n = Math.max(1, Math.round((b - a) / step));
    for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n);
    return out;
  }

  // ---- intervals ----

  private updateBars(): void {
    for (const player of world.getAllPlayers()) {
      if (!player.isValid) continue;
      if (Safe.mainhand(player)?.typeId === Items.PLAN) continue; // the preview owns the bar
      const build = store.nearest(player.dimension.id, player.location, Config.HUD_RANGE, true);
      if (build) {
        Text.actionBar(player, this.barFor(build, build.progress()));
        continue;
      }
      const done = store.nearest(player.dimension.id, player.location, Config.HUD_RANGE, false);
      if (done && done.data.complete) {
        const when = this.completedAt.get(done.id);
        if (when !== undefined && system.currentTick - when < Hud.DONE_BAR_TICKS) Text.actionBar(player, Text.t(Keys.BAR_DONE));
      }
    }
  }

  private drawMarks(): void {
    for (const build of store.all()) {
      if (build.data.complete) continue;
      const players = this.playersNear(build, Config.MARKS_RANGE);
      if (players.length === 0) continue;
      const progress = build.progress();
      if (progress.step > build.layout.stepCount) continue;
      const boxes: Box[] = [];
      for (const piece of build.pendingPieces(progress.step)) {
        const local = piece.outline();
        if (local) boxes.push(build.frame.worldBox(local));
      }
      if (progress.step === build.layout.stepCount) {
        // the tent has no cells: outline the platform floor
        const { footprint: f, floorHeight } = build.layout.dims;
        boxes.push(build.frame.worldBox({ uMin: f.uMin, uMax: f.uMax + 1, vMin: f.vMin, vMax: f.vMax + 1, yMin: floorHeight, yMax: floorHeight }));
      }
      for (const player of players) for (const box of boxes) this.drawBox(player, box, Particles.WHITE);
    }
  }
}

export const hud = new Hud();
