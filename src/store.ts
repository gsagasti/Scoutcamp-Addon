// Persists builds in world dynamic properties and indexes their cells, so any world cell can be traced back
// to the builds whose pieces occupy it.
import { Build, type BuildData } from "./build.js";
import { Safe, type CellPos } from "./helpers/safe.js";
import { Vec } from "./helpers/vec.js";
import { Props } from "./ids.js";
import { Layouts } from "./layouts/registry.js";
import { Frame } from "./world/frame.js";
import type { Layout } from "./layouts/layout.js";

export class Store {
  private readonly builds = new Map<string, Build>();
  // world cell → build ids whose pieces (placed or not) occupy that cell
  private readonly cellIndex = new Map<string, Set<string>>();
  private loaded = false;

  public load(): void {
    if (this.loaded) return;
    this.loaded = true;
    const idsRaw = Safe.worldProperty(Props.BUILD_IDS);
    const ids = typeof idsRaw === "string" ? Safe.json(idsRaw) : undefined;
    if (!Safe.isStringArray(ids)) {
      if (idsRaw !== undefined) console.warn("[scoutcamp] build list is corrupt; starting empty");
      return;
    }
    for (const id of ids) {
      const raw = Safe.worldProperty(Props.BUILD_PREFIX + id);
      const build = typeof raw === "string" ? Store.parse(Safe.json(raw)) : undefined;
      if (!build) {
        console.warn(`[scoutcamp] build ${id} is corrupt; discarded`);
        Safe.setWorldProperty(Props.BUILD_PREFIX + id, undefined);
        continue;
      }
      this.index(build);
    }
    this.saveIds();
  }

  // Validates saved JSON field by field; undefined when anything is off
  private static parse(raw: unknown): Build | undefined {
    if (!Safe.isRecord(raw)) return undefined;
    const { id, dimension, origin, facing, owner, placed, complete, tentEntity } = raw;
    const layout = Layouts.byId(typeof raw.layout === "string" ? raw.layout : Layouts.default.id);
    if (!layout) return undefined;
    if (typeof id !== "string" || typeof dimension !== "string" || typeof owner !== "string") return undefined;
    if (!Safe.isRecord(origin) || !Safe.isInt(origin.x) || !Safe.isInt(origin.y) || !Safe.isInt(origin.z)) return undefined;
    if (!Frame.isFacing(facing)) return undefined;
    if (!Safe.isStringArray(placed)) return undefined;
    if (typeof complete !== "boolean") return undefined;
    if (tentEntity !== undefined && typeof tentEntity !== "string") return undefined;
    const data: BuildData = {
      id,
      layout: layout.id,
      dimension,
      origin: { x: origin.x, y: origin.y, z: origin.z },
      facing,
      owner,
      placed: placed.filter((p) => layout.byId(p) !== undefined),
      complete,
    };
    if (tentEntity !== undefined) data.tentEntity = tentEntity;
    return new Build(data, layout);
  }

  public all(): Build[] {
    return [...this.builds.values()];
  }

  public get(id: string): Build | undefined {
    return this.builds.get(id);
  }

  // Creates and persists a new build of a layout at a frame, owned by a player
  public create(layout: Layout, dimensionId: string, frame: Frame, ownerId: string): Build {
    const raw = Safe.worldProperty(Props.NEXT_ID);
    const n = Safe.isInt(raw) ? raw : 1;
    Safe.setWorldProperty(Props.NEXT_ID, n + 1);
    const build = new Build(
      { id: `b${n}`, layout: layout.id, dimension: dimensionId, origin: frame.origin, facing: frame.facing, owner: ownerId, placed: [], complete: false },
      layout,
    );
    this.index(build);
    this.save(build);
    this.saveIds();
    return build;
  }

  public remove(id: string): void {
    const build = this.builds.get(id);
    if (!build) return;
    this.unindex(build);
    Safe.setWorldProperty(Props.BUILD_PREFIX + id, undefined);
    this.saveIds();
  }

  public save(build: Build): void {
    if (!this.builds.has(build.id)) return; // cancelled meanwhile
    Safe.setWorldProperty(Props.BUILD_PREFIX + build.id, build.toJSON());
  }

  // Builds whose pieces occupy a world cell
  public buildsAt(dimensionId: string, cell: CellPos): Build[] {
    const ids = this.cellIndex.get(Vec.key(dimensionId, cell));
    if (!ids) return [];
    const out: Build[] = [];
    for (const id of ids) {
      const b = this.builds.get(id);
      if (b) out.push(b);
    }
    return out;
  }

  // Unfinished build owned by a player, if any
  public unfinishedOf(playerId: string): Build | undefined {
    for (const b of this.builds.values()) if (b.data.owner === playerId && !b.data.complete) return b;
    return undefined;
  }

  // Nearest build (any owner) to a point in a dimension, optionally only unfinished ones
  public nearest(dimensionId: string, point: { x: number; y: number; z: number }, maxDistance: number, unfinishedOnly: boolean): Build | undefined {
    let best: Build | undefined;
    let bestD = maxDistance;
    for (const b of this.builds.values()) {
      if (b.dimensionId !== dimensionId) continue;
      if (unfinishedOnly && b.data.complete) continue;
      const d = Vec.distance(b.frame.platformCenter(1), point);
      if (d <= bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  private index(build: Build): void {
    this.builds.set(build.id, build);
    for (const p of build.layout.pieces) {
      for (const c of p.cells) {
        const key = Vec.key(build.dimensionId, build.frame.cell(c));
        let set = this.cellIndex.get(key);
        if (!set) {
          set = new Set();
          this.cellIndex.set(key, set);
        }
        set.add(build.id);
      }
    }
  }

  private unindex(build: Build): void {
    this.builds.delete(build.id);
    for (const p of build.layout.pieces) {
      for (const c of p.cells) {
        const key = Vec.key(build.dimensionId, build.frame.cell(c));
        const set = this.cellIndex.get(key);
        if (!set) continue;
        set.delete(build.id);
        if (set.size === 0) this.cellIndex.delete(key);
      }
    }
  }

  private saveIds(): void {
    Safe.setWorldProperty(Props.BUILD_IDS, JSON.stringify([...this.builds.keys()]));
  }
}

export const store = new Store();
