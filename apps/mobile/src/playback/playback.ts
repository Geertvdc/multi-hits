/** The only way the app controls music, so the music service can be replaced. */
export interface Playback {
  /** Starts a song, connecting first if needed. This may briefly switch to another app. */
  play(uri: string): Promise<void>;
  pause(): Promise<void>;
  /** Continues the paused song, reconnecting if needed. */
  resume(): Promise<void>;
  /** The song the music service says is loaded, or null when not connected. */
  currentUri(): Promise<string | null>;
  disconnect(): Promise<void>;
}
