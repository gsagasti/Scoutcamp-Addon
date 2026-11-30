// Persists builds in world dynamic properties and indexes their cells, so any world cell can be traced back
// to the builds whose pieces occupy it.
import { Build, type BuildData } from "./build.js";
import { Safe, type CellPos } from "./helpers/safe.js";
import { Vec } from "./helpers/vec.js";
import { Props } from "./ids.js";
import type { Layout } from "./layouts/layout.js";
import { Layouts } from "./layouts/registry.js";
import { Frame } from "./world/frame.js";

export class Store {
  private readonly builds = new Map<string, Build>();
  private readonly cellIndex = new Map<string, Set<string>>(); // world cell → ids of the builds with a piece there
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
      if (build) this.index(build);
      else {
        console.warn(`[scoutcamp] build ${id} is corrupt; discarded`);
        Safe.setWorldProperty(Props.BUILD_PREFIX + id, undefined);
      }
    }
    this.saveIds();
  }

  // Validates saved JSON field by field; undefined when anything is off
  private static parse(raw: unknown): Build | undefined {
    if (!Safe.isRecord(raw)) return undefined;
    const { id, dimension, origin, facing, owner, placed, complete, recorded, tentEntity } = raw;
    const layout = Layouts.byId(typeof raw.layout === "string" ? raw.layout : Layouts.first.id);
    if (!layout || typeof id !== "string" || typeof dimension !== "string" || typeof owner !== "string") return undefined;
    if (!Safe.isRecord(origin) || !Safe.isInt(origin.x) || !Safe.isInt(origin.y) || !Safe.isInt(origin.z)) return undefined;
    if (!Frame.isFacing(facing) || !Safe.isStringArray(placed) || typeof complete !== "boolean") return undefined;
    if (tentEntity !== undefined && typeof tentEntity !== "string") return undefined;
    if (recorded !== undefined && typeof recorded !== "boolean") return undefined;
    const data: BuildData = {
      id,
      layout: layout.id,
      dimension,
      origin: { x: origin.x, y: origin.y, z: origin.z },
      facing,
      owner,
      placed: placed.filter((p) => layout.byId(p)),
      complete,
    };
    if (tentEntity !== undefined) data.tentEntity = tentEntity;
    if (recorded !== undefined) data.recorded = recorded;
    return new Build(data, layout);
  }

  public all(): Build[] {
    return [...this.builds.values()];
  }

  public get(id: string): Build | undefined {
    return this.builds.get(id);
  }

  public create(layout: Layout, dimensionId: string, frame: Frame, ownerId: string): Build {
    const n = Safe.worldProperty(Props.NEXT_ID);
    const id = `b${Safe.isInt(n) ? n : 1}`;
    Safe.setWorldProperty(Props.NEXT_ID, (Safe.isInt(n) ? n : 1) + 1);
    const build = new Build(
      { id, layout: layout.id, dimension: dimensionId, origin: frame.origin, facing: frame.facing, owner: ownerId, placed: [], complete: false },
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
    this.builds.delete(id);
    for (const key of this.cellKeys(build)) {
      const set = this.cellIndex.get(key);
      set?.delete(id);
      if (set?.size === 0) this.cellIndex.delete(key);
    }
    Safe.setWorldProperty(Props.BUILD_PREFIX + id, undefined);
    this.saveIds();
  }

  public save(build: Build): void {
    if (this.builds.has(build.data.id)) Safe.setWorldProperty(Props.BUILD_PREFIX + build.data.id, build.toJSON());
  }

  public buildsAt(dimensionId: string, cell: CellPos): Build[] {
    return [...(this.cellIndex.get(Vec.key(dimensionId, cell)) ?? [])].flatMap((id) => this.builds.get(id) ?? []);
  }

  public unfinishedOf(playerId: string): Build | undefined {
    return this.all().find((b) => b.data.owner === playerId && !b.data.complete);
  }

  // Nearest build (any owner) to a point in a dimension, optionally only unfinished ones
  public nearest(dimensionId: string, point: { x: number; y: number; z: number }, maxDistance: number, unfinishedOnly: boolean): Build | undefined {
    let best: Build | undefined;
    let bestD = maxDistance;
    for (const b of this.builds.values()) {
      if (b.data.dimension !== dimensionId || (unfinishedOnly && b.data.complete)) continue;
      const d = Vec.distance(b.frame.platformCenter(1), point);
      if (d > bestD) continue;
      bestD = d;
      best = b;
    }
    return best;
  }

  private index(build: Build): void {
    this.builds.set(build.data.id, build);
    for (const key of this.cellKeys(build)) {
      if (!this.cellIndex.has(key)) this.cellIndex.set(key, new Set());
      this.cellIndex.get(key)?.add(build.data.id);
    }
  }

  private cellKeys(build: Build): string[] {
    return build.layout.pieces.flatMap((p) => p.cells.map((c) => Vec.key(build.data.dimension, build.frame.cell(c))));
  }

  private saveIds(): void {
    Safe.setWorldProperty(Props.BUILD_IDS, JSON.stringify([...this.builds.keys()]));
  }
}

export const store = new Store();
