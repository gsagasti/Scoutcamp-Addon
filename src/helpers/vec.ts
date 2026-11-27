import type { Vector3 } from "@minecraft/server";
import type { CellPos } from "./safe.js";

// Small vector and range helpers for block cells
export class Vec {
  public static floor(v: Vector3): CellPos {
    return { x: Math.floor(v.x), y: Math.floor(v.y), z: Math.floor(v.z) };
  }

  public static key(dimensionId: string, p: CellPos): string {
    return `${dimensionId}|${p.x}|${p.y}|${p.z}`;
  }

  public static distance(a: Vector3, b: Vector3): number {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  }

  // Integers from a to b, both included
  public static range(a: number, b: number): number[] {
    const out: number[] = [];
    for (let i = a; i <= b; i++) out.push(i);
    return out;
  }

  public static boxesOverlap(a: { min: CellPos; max: CellPos }, b: { min: CellPos; max: CellPos }): boolean {
    return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.y <= b.max.y && a.max.y >= b.min.y && a.min.z <= b.max.z && a.max.z >= b.min.z;
  }
}
