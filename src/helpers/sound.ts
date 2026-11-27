import type { Dimension, Player, Vector3 } from "@minecraft/server";
import type { SoundSpec } from "../ids.js";

export class Sound {
  // Only this player hears it (feedback for their own action)
  public static to(player: Player, sound: SoundSpec): void {
    try {
      player.playSound(sound.id, { pitch: sound.pitch, volume: 1 });
    } catch {
      // player gone
    }
  }

  // Everybody nearby hears it (a piece being placed)
  public static at(dimension: Dimension, location: Vector3, sound: SoundSpec): void {
    try {
      dimension.playSound(sound.id, location, { pitch: sound.pitch, volume: 1 });
    } catch {
      // unloaded
    }
  }
}
