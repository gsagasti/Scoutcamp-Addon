import type { Dimension, Player, Vector3 } from "@minecraft/server";
import type { SoundSpec } from "./ids.js";

// Sound only the player hears (feedback for their own action)
export function playSoundTo(player: Player, sound: SoundSpec): void {
  try {
    player.playSound(sound.id, { pitch: sound.pitch, volume: 1 });
  } catch {
    // player gone
  }
}

// Sound everybody nearby hears (a piece being placed)
export function playSoundAt(dimension: Dimension, location: Vector3, sound: SoundSpec): void {
  try {
    dimension.playSound(sound.id, location, { pitch: sound.pitch, volume: 1 });
  } catch {
    // unloaded
  }
}
