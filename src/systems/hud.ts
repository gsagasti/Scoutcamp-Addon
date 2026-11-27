// Everything the player sees and hears about a build: action bar, titles, chat progress, celebration and the
// particle outlines of pending pieces.
import { system, world, type Player, type Vector3 } from "@minecraft/server";
import type { Build, StepProgress } from "../build.js";
import { Safe } from "../helpers/safe.js";
import { Sound } from "../helpers/sound.js";
import { Keys, Text } from "../helpers/text.js";
import { Vec } from "../helpers/vec.js";
import { Items, Particles, Sounds } from "../ids.js";
import { store } from "../store.js";

export interface Box {
  readonly min: Vector3;
  readonly max: Vector3;
}

export class Hud {
  public static readonly NEAR_RANGE = 16; // a player this close to a build sees its bar and step titles
  public static readonly MARKS_RANGE = 24; // and this close, the particle marks
  private readonly completedAt = new Map<string, number>();

  public start(): void {
    system.runInterval(() => Safe.guarded("hud.bar", () => this.updateBars()), 10);
    system.runInterval(() => Safe.guarded("hud.marks", () => this.drawMarks()), 20); // the particles live 1.2 s, so marks never flicker
  }

  public barFor(build: Build, progress: StepProgress) {
    if (progress.step > build.layout.stepCount) return Text.t(Keys.BAR_DONE);
    if (progress.step === 1 || progress.step === build.layout.stepCount) return Text.t(Keys.BAR_STEP(build.layout.id, progress.step));
    return Text.t(Keys.BAR_STEP(build.layout.id, progress.step), String(progress.done)); // the lang text carries "/total"
  }

  // Step completed → sound + title for everyone near; otherwise a short progress line for the player who acted
  public announceChange(build: Build, before: StepProgress, actor?: Player): void {
    const after = build.progress();
    const stepName = (step: number) => Text.t(Keys.STEP_NAME(build.layout.id, step));
    if (after.step > before.step && after.step <= build.layout.stepCount) {
      const dim = build.dimension();
      if (dim) Sound.at(dim, build.frame.platformCenter(1), Sounds.STEP_DONE);
      for (const p of this.playersNear(build, Hud.NEAR_RANGE))
        Text.title(p, Text.t(Keys.TITLE_STEP_DONE, stepName(before.step)), Text.t(Keys.TITLE_NEXT, stepName(after.step)));
    } else if (actor && after.step === before.step && after.done !== before.done && after.step <= build.layout.stepCount) {
      Text.send(actor, Text.t(Keys.MSG_PROGRESS, stepName(after.step), `${after.done}/${after.total}`));
    }
  }

  // The tent went up: fanfare, particles, final title
  public announceFinished(build: Build, actor?: Player): void {
    this.completedAt.set(build.data.id, system.currentTick);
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
    for (const p of this.playersNear(build, Hud.MARKS_RANGE)) Text.title(p, Text.t(Keys.TITLE_FINISHED), Text.t(Keys.TITLE_FINISHED_SUB));
    if (actor) Text.send(actor, Text.t(Keys.BAR_DONE));
  }

  public playersNear(build: Build, range: number): Player[] {
    try {
      const c = build.frame.platformCenter(1);
      return world
        .getAllPlayers()
        .filter((p) => p.isValid && p.dimension.id === build.data.dimension && Math.hypot(p.location.x - c.x, p.location.y - c.y, p.location.z - c.z) <= range);
    } catch {
      return [];
    }
  }

  // Outline of a box drawn with particles only this player sees: one per block of edge, at most 80 per box
  public drawBox(player: Player, { min, max }: Box, particle: string): void {
    const axis = (a: number, b: number): number[] => {
      const n = Math.max(1, Math.round(b - a));
      return Vec.range(0, n).map((i) => a + ((b - a) * i) / n);
    };
    const points: Vector3[] = [];
    for (const x of axis(min.x, max.x)) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) points.push({ x, y, z });
    for (const y of axis(min.y, max.y)) for (const x of [min.x, max.x]) for (const z of [min.z, max.z]) points.push({ x, y, z });
    for (const z of axis(min.z, max.z)) for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) points.push({ x, y, z });
    const stride = Math.max(1, Math.ceil(points.length / 80));
    try {
      for (let i = 0; i < points.length; i += stride) player.spawnParticle(particle, points[i] ?? min);
    } catch {
      // unloaded or player gone
    }
  }

  private updateBars(): void {
    for (const player of world.getAllPlayers()) {
      if (!player.isValid || Safe.mainhand(player)?.typeId === Items.PLAN) continue; // the preview owns the bar
      const build = store.nearest(player.dimension.id, player.location, Hud.NEAR_RANGE, true);
      if (build) {
        Text.actionBar(player, this.barFor(build, build.progress()));
        continue;
      }
      const done = store.nearest(player.dimension.id, player.location, Hud.NEAR_RANGE, false);
      const when = done && this.completedAt.get(done.data.id);
      if (when !== undefined && system.currentTick - when < 1200) Text.actionBar(player, Text.t(Keys.BAR_DONE)); // "tent ready" shows for a minute
    }
  }

  // Is the point within the player's field of view (roughly a 140 degree cone)?
  private static looksAt(player: Player, point: Vector3): boolean {
    try {
      const head = player.getHeadLocation();
      const view = player.getViewDirection();
      const d = Vec.distance(head, point);
      return d < 2 || ((point.x - head.x) * view.x + (point.y - head.y) * view.y + (point.z - head.z) * view.z) / d > 0.35;
    } catch {
      return false;
    }
  }

  private drawMarks(): void {
    for (const build of store.all()) {
      if (build.data.complete) continue;
      const players = this.playersNear(build, Hud.MARKS_RANGE).filter((p) => Hud.looksAt(p, build.frame.platformCenter(1)));
      const progress = build.progress();
      if (players.length === 0 || progress.step > build.layout.stepCount) continue;
      const boxes = build.pendingPieces(progress.step).flatMap((p) => {
        const local = p.outline();
        return local ? [build.frame.worldBox(local)] : [];
      });
      if (progress.step === build.layout.stepCount) {
        const { footprint: f, floorHeight } = build.layout.dims; // the tent has no cells: outline the floor
        boxes.push(build.frame.worldBox({ uMin: f.uMin, uMax: f.uMax + 1, vMin: f.vMin, vMax: f.vMax + 1, yMin: floorHeight, yMax: floorHeight }));
      }
      for (const player of players) for (const box of boxes) this.drawBox(player, box, Particles.WHITE);
    }
  }
}

export const hud = new Hud();
