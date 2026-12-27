import AsyncStorage from '@react-native-async-storage/async-storage';
import { type Genre, GENRES } from '@multi-hits/catalog';
import {
  DEFAULT_SETTINGS,
  isTeamMode,
  LIMITS,
  type Mode,
  type Settings,
  suggestedLength,
  TEAM_IDS,
  type TeamId,
} from '@multi-hits/game';
import { cleanName, PLAYER_COLOURS, type PlayerColour } from '@multi-hits/protocol';

export interface LocalPlayer {
  readonly name: string;
  readonly colour: PlayerColour;
  /** Always set, but only used in games for teams. */
  readonly team: TeamId;
}

/** What the setup screen remembers for next time. */
export interface LocalSetup {
  readonly players: readonly LocalPlayer[];
  readonly settings: Settings;
  /** Whether the players chose a length. Until then it follows the number of players. */
  readonly ownLength: boolean;
}

export const SETUP_KEY = 'multi-hits/local-setup/v1';
/** What can be played on one phone. */
export const LOCAL_MODES = [
  'timeline',
  'year',
  'teamTimeline',
  'tugOfWar',
  'proveIt',
] as const satisfies readonly Mode[];
export const MAX_PLAYERS = LIMITS.players.year.max;

export const EMPTY_SETUP: LocalSetup = {
  players: [],
  settings: { ...DEFAULT_SETTINGS, ...suggestedLength(DEFAULT_SETTINGS.mode, 2) },
  ownLength: false,
};

/** Changes the players, and with them the suggested length. */
export function withPlayers(setup: LocalSetup, players: readonly LocalPlayer[]): LocalSetup {
  const settings = setup.ownLength
    ? setup.settings
    : { ...setup.settings, ...suggestedLength(setup.settings.mode, players.length) };
  return { ...setup, players, settings };
}

/** Why a name cannot be added, or null. */
export function nameProblem(players: readonly LocalPlayer[], typed: string): string | null {
  const name = cleanName(typed);
  if (name === null) return 'Type a name first';
  if (players.length >= MAX_PLAYERS) return `There is room for ${MAX_PLAYERS} players`;
  const isTaken = players.some((player) => player.name.toLowerCase() === name.toLowerCase());
  return isTaken ? `There already is a player called ${name}` : null;
}

export function addPlayer(players: readonly LocalPlayer[], typed: string): LocalPlayer[] {
  const colour = PLAYER_COLOURS.find((free) => players.every((player) => player.colour !== free));
  const size = (team: TeamId) => players.filter((player) => player.team === team).length;
  const team = size('B') < size('A') ? 'B' : 'A';
  return [...players, { name: cleanName(typed) ?? '?', colour: colour ?? 'coral', team }];
}

/** Teams of equal size, or one player apart. The names stay in the same order. */
export function shuffleTeams(
  players: readonly LocalPlayer[],
  random: () => number = Math.random,
): LocalPlayer[] {
  const drawn = players.map(({ name }) => ({ name, order: random() }));
  drawn.sort((a, b) => a.order - b.order);
  const teams = new Map(drawn.map(({ name }, index) => [name, TEAM_IDS[index % 2]!]));
  return players.map((player) => ({ ...player, team: teams.get(player.name)! }));
}

/** Why the teams cannot play each other, or null. */
export const teamProblem = (mode: Mode, players: readonly LocalPlayer[]): string | null =>
  isTeamMode(mode) && TEAM_IDS.some((id) => players.every(({ team }) => team !== id))
    ? 'Both teams need someone.'
    : null;

/** Keeps what is usable. Damaged data must never block the game. */
export function parseSetup(json: string | null): LocalSetup {
  try {
    const saved = JSON.parse(json ?? '{}') as Partial<Record<keyof LocalSetup, unknown>>;
    const names = Array.isArray(saved.players)
      ? (saved.players as { name?: unknown; team?: unknown }[])
      : [];
    let players: LocalPlayer[] = [];
    for (const entry of names) {
      const name = entry?.name;
      if (typeof name === 'string' && nameProblem(players, name) === null) {
        players = addPlayer(players, name).map((player, index, all) => {
          const team = TEAM_IDS.find((id) => id === entry.team);
          return team && index === all.length - 1 ? { ...player, team } : player;
        });
      }
    }
    const ownLength = saved.ownLength === true;
    const settings = parseSettings(saved.settings);
    return withPlayers({ players, settings, ownLength }, players);
  } catch {
    return EMPTY_SETUP;
  }
}

function parseSettings(saved: unknown): Settings {
  const { mode, songsToWin, rounds, decades, genres, answerSeconds } = {
    ...(saved as Partial<Record<keyof Settings, unknown>> | undefined),
  };
  const within = (value: unknown, { min, max }: { min: number; max: number }, other: number) =>
    typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
      ? value
      : other;
  return {
    ...DEFAULT_SETTINGS,
    mode: LOCAL_MODES.find((value) => value === mode) ?? DEFAULT_SETTINGS.mode,
    songsToWin: within(songsToWin, LIMITS.songsToWin, DEFAULT_SETTINGS.songsToWin),
    rounds: within(rounds, LIMITS.rounds, DEFAULT_SETTINGS.rounds),
    decades: Array.isArray(decades)
      ? decades.filter((decade) => typeof decade === 'number' && decade % 10 === 0)
      : [],
    genres: Array.isArray(genres)
      ? genres.filter((genre): genre is Genre => GENRES.includes(genre as Genre))
      : [],
    answerSeconds: answerSeconds === 30 || answerSeconds === 60 ? answerSeconds : null,
  };
}

export async function loadSetup(): Promise<LocalSetup> {
  try {
    return parseSetup(await AsyncStorage.getItem(SETUP_KEY));
  } catch {
    return EMPTY_SETUP;
  }
}

/** Never fails: without storage the names are simply not remembered. */
export async function saveSetup(setup: LocalSetup): Promise<void> {
  try {
    await AsyncStorage.setItem(SETUP_KEY, JSON.stringify(setup));
  } catch {
    // Nothing the player can do about it.
  }
}
