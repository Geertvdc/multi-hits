export interface AppSettings {
  /** Last used player name. */
  readonly name: string;
  /** Address of the party server for the phone app, such as http://192.168.1.20:8787. */
  readonly serverUrl: string;
  readonly haptics: boolean;
  readonly favourites: readonly string[];
}

export interface AppSettingsStore {
  readonly settings: AppSettings;
  /** False until the saved settings are read. */
  readonly ready: boolean;
  readonly update: (changes: Partial<AppSettings>) => void;
}
