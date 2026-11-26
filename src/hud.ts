// Action bar, titles, step feedback and the particle outlines of pending pieces.
import { system, world, type Player, type Vector3 } from "@minecraft/server";
import { Config } from "./config.js";
import { Particles, Sounds } from "./ids.js";
import { FLOOR_HEIGHT, STEP_COUNT } from "./layout.js";
import { playSoundAt, playSoundTo } from "./sound.js";
import { guarded, safeGetMainhand } from "./safe.js";
import { Items } from "./ids.js";
import { store, type Build, type StepProgress } from "./store.js";
import { Keys, counter, setActionBar, showTitle, t, sendMessage } from "./text.js";

const MAX_PARTICLES_PER_BOX = 160;

// Outline of an axis-aligned box drawn with particles only this player sees
export function drawBox(player: Player, box: { min: Vector3; max: Vector3 }, particle: string): void {
  const { min, max } = box;
  const step = Config.OUTLINE_STEP;
  const xs = axisPoints(min.x, max.x, step);
  const ys = axisPoints(min.y, max.y, step);
  const zs = axisPoints(min.z, max.z, step);
  const points: Vector3[] = [];
  for (const x of xs) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) points.push({ x, y, z });
  for (const y of ys) for (const x of [min.x, max.x]) for (const z of [min.z, max.z]) points.push({ x, y, z });
  for (const z of zs) for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) points.push({ x, y, z });
  const stride = Math.max(1, Math.ceil(points.length / MAX_PARTICLES_PER_BOX));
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

function axisPoints(a: number, b: number, step: number): number[] {
  const out: number[] = [];
  const n = Math.max(1, Math.round((b - a) / step));
  for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n);
  return out;
}

// Flat rectangle (4 edges) at a given height
export function drawRect(player: Player, min: Vector3, max: Vector3, y: number, particle: string): void {
  drawBox(player, { min: { x: min.x, y, z: min.z }, max: { x: max.x, y, z: max.z } }, particle);
}

export function barForProgress(progress: StepProgress) {
  if (progress.step > STEP_COUNT) return t(Keys.BAR_DONE);
  if (progress.step === 1 || progress.step === STEP_COUNT) return t(Keys.BAR_STEP(progress.step));
  return t(Keys.BAR_STEP(progress.step), String(progress.done)); // the lang text carries "/total"
}

const completedAt = new Map<string, number>();
const DONE_BAR_TICKS = 1200;

export function markCompleted(build: Build): void {
  completedAt.set(build.id, system.currentTick);
}

// Called after any change of a build. Compares the step before/after and tells nearby players.
export function announceChange(build: Build, before: StepProgress, actor?: Player): void {
  const after = build.progress();
  const dim = build.dimension();
  const at = build.frame.platformCenter(1);
  if (after.step > STEP_COUNT && before.step <= STEP_COUNT) return; // the tent module shows the final title
  if (after.step > before.step) {
    // one or more steps completed
    if (dim) playSoundAt(dim, at, Sounds.STEP_DONE);
    const doneName = t(Keys.STEP_NAME(before.step));
    const next = after.step <= STEP_COUNT ? t(Keys.TITLE_NEXT, t(Keys.STEP_NAME(after.step))) : undefined;
    for (const p of playersNear(build, Config.HUD_RANGE)) showTitle(p, t(Keys.TITLE_STEP_DONE, doneName), next);
  } else if (actor && after.step === before.step && after.done !== before.done && after.step <= STEP_COUNT) {
    sendMessage(actor, t(Keys.MSG_PROGRESS, t(Keys.STEP_NAME(after.step)), counter(after.done, after.total)));
  }
}

export function playersNear(build: Build, range: number): Player[] {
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

export function denied(player: Player): void {
  playSoundTo(player, Sounds.DENIED);
}

export class Hud {
  start(): void {
    system.runInterval(() => guarded("hud.bar", () => this.updateBars()), Config.HUD_INTERVAL_TICKS);
    system.runInterval(() => guarded("hud.marks", () => this.drawMarks()), Config.MARKS_INTERVAL_TICKS);
  }

  private updateBars(): void {
    for (const player of world.getAllPlayers()) {
      if (!player.isValid) continue;
      if (safeGetMainhand(player)?.typeId === Items.PLAN) continue; // the preview owns the bar
      const build = store.nearest(player.dimension.id, player.location, Config.HUD_RANGE, true);
      if (build) {
        setActionBar(player, barForProgress(build.progress()));
        continue;
      }
      const done = store.nearest(player.dimension.id, player.location, Config.HUD_RANGE, false);
      if (done && done.data.complete) {
        const when = completedAt.get(done.id);
        if (when !== undefined && system.currentTick - when < DONE_BAR_TICKS) setActionBar(player, t(Keys.BAR_DONE));
      }
    }
  }

  private drawMarks(): void {
    for (const build of store.all()) {
      if (build.data.complete) continue;
      const players = playersNear(build, Config.MARKS_RANGE);
      if (players.length === 0) continue;
      const progress = build.progress();
      if (progress.step > STEP_COUNT) continue;
      const boxes = build
        .pendingPieces(progress.step)
        .map((p) => build.frame.pieceOutline(p))
        .filter((b): b is { min: Vector3; max: Vector3 } => b !== undefined);
      if (progress.step === STEP_COUNT) {
        // the tent has no cells: outline the platform
        boxes.push(build.frame.worldBox({ uMin: 0, uMax: 4, vMin: 0, vMax: 4, yMin: FLOOR_HEIGHT, yMax: FLOOR_HEIGHT }));
      }
      for (const player of players) for (const box of boxes) drawBox(player, box, Particles.WHITE);
    }
  }
}

export const hud = new Hud();
