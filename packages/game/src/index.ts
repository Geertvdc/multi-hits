/** Rules for the timeline game. Pure functions: every action returns a new game. */

export interface GameSong {
  readonly id: string;
  /** Year of the original release. */
  readonly year: number;
}

export interface Player<S extends GameSong> {
  readonly id: string;
  readonly name: string;
  readonly tokens: number;
  /** Songs won so far, oldest first. */
  readonly timeline: readonly S[];
}

/**
 * A place in a timeline: 0 is before the first song, 1 is between the first and second, and so on.
 */
export type Slot = number;

export interface Challenge {
  readonly playerId: string;
  readonly slot: Slot;
}

export interface Game<S extends GameSong> {
  readonly players: readonly Player<S>[];
  readonly activePlayerIndex: number;
  /** The song being guessed. Screens must keep it secret until the phase is `revealed`. */
  readonly song: S;
  readonly deck: readonly S[];
  readonly phase: 'placing' | 'challenging' | 'revealed';
  readonly placement: Slot | null;
  readonly challenges: readonly Challenge[];
  /** Who won the revealed song, or null when nobody placed it correctly. */
  readonly songWinnerId: string | null;
  readonly bonusAwarded: boolean;
  readonly songsToWin: number;
  /** Filled when the game is over. More than one player means a draw. */
  readonly winnerIds: readonly string[];
}

export const STARTING_TOKENS = 2;
export const MAX_TOKENS = 5;
export const DEFAULT_SONGS_TO_WIN = 10;

export interface NewGameOptions<S extends GameSong> {
  playerNames: readonly string[];
  songs: readonly S[];
  songsToWin?: number;
  /** Returns a number from 0 up to 1. Pass a fixed one to make a game repeatable. */
  random?: () => number;
}

/** Shuffles the songs, deals one to each player and draws the first song to guess. */
export function createGame<S extends GameSong>(options: NewGameOptions<S>): Game<S> {
  const { playerNames, songs, songsToWin = DEFAULT_SONGS_TO_WIN, random = Math.random } = options;
  if (playerNames.length < 2) throw new Error('A game needs at least 2 players.');
  if (songsToWin < 2) throw new Error('A game needs at least 2 songs to win.');
  if (songs.length <= playerNames.length) throw new Error('There are not enough songs.');

  const shuffled = shuffle(songs, random);
  const players = playerNames.map((name, index) => ({
    id: `player-${index + 1}`,
    name,
    tokens: STARTING_TOKENS,
    timeline: [shuffled[index]!],
  }));

  return {
    players,
    activePlayerIndex: 0,
    song: shuffled[players.length]!,
    deck: shuffled.slice(players.length + 1),
    phase: 'placing',
    placement: null,
    challenges: [],
    songWinnerId: null,
    bonusAwarded: false,
    songsToWin,
    winnerIds: [],
  };
}

export function activePlayer<S extends GameSong>(game: Game<S>): Player<S> {
  return game.players[game.activePlayerIndex]!;
}

export function isOver<S extends GameSong>(game: Game<S>): boolean {
  return game.winnerIds.length > 0;
}

/** The active player chooses where the song belongs in their own timeline. */
export function placeSong<S extends GameSong>(game: Game<S>, slot: Slot): Game<S> {
  requirePhase(game, 'placing');
  requireSlot(game, slot);
  return { ...game, phase: 'challenging', placement: slot };
}

/** Whether a player may still bet against the placement. */
export function canChallenge<S extends GameSong>(game: Game<S>, playerId: string): boolean {
  const player = game.players.find(({ id }) => id === playerId);
  return (
    game.phase === 'challenging' &&
    player !== undefined &&
    player.id !== activePlayer(game).id &&
    player.tokens > 0 &&
    openSlots(game).length > 0 &&
    !game.challenges.some((challenge) => challenge.playerId === playerId)
  );
}

/** Slots in the active player's timeline that nobody has chosen yet. */
export function openSlots<S extends GameSong>(game: Game<S>): Slot[] {
  const taken = new Set([game.placement, ...game.challenges.map(({ slot }) => slot)]);
  const slots = Array.from({ length: activePlayer(game).timeline.length + 1 }, (_, slot) => slot);
  return slots.filter((slot) => !taken.has(slot));
}

/** Another player spends a token to bet that the song belongs in a different slot. */
export function challenge<S extends GameSong>(
  game: Game<S>,
  playerId: string,
  slot: Slot,
): Game<S> {
  requirePhase(game, 'challenging');
  if (!canChallenge(game, playerId)) throw new Error('This player cannot challenge.');
  if (!openSlots(game).includes(slot)) throw new Error('This place is not available.');
  return {
    ...game,
    players: changeTokens(game.players, playerId, -1),
    challenges: [...game.challenges, { playerId, slot }],
  };
}

/** Shows the answer and gives the song to whoever had it right, active player first. */
export function reveal<S extends GameSong>(game: Game<S>): Game<S> {
  requirePhase(game, 'challenging');
  const { timeline, id: activeId } = activePlayer(game);

  const guesses = [{ playerId: activeId, slot: game.placement! }, ...game.challenges];
  const songWinnerId =
    guesses.find(({ slot }) => isCorrectSlot(timeline, game.song, slot))?.playerId ?? null;

  const players = game.players.map((player) =>
    player.id === songWinnerId
      ? { ...player, timeline: insertByYear(player.timeline, game.song) }
      : player,
  );
  return {
    ...game,
    phase: 'revealed',
    players,
    songWinnerId,
    winnerIds: findWinners(players, game.songsToWin, game.deck.length),
  };
}

/** Rewards the active player for naming the artist and title. The group decides if it was right. */
export function awardBonus<S extends GameSong>(game: Game<S>): Game<S> {
  requirePhase(game, 'revealed');
  if (game.bonusAwarded) throw new Error('The bonus was already given.');
  return {
    ...game,
    players: changeTokens(game.players, activePlayer(game).id, 1),
    bonusAwarded: true,
  };
}

/** Moves on to the next player with a new song. */
export function nextTurn<S extends GameSong>(game: Game<S>): Game<S> {
  requirePhase(game, 'revealed');
  if (isOver(game)) throw new Error('The game is over.');
  return {
    ...game,
    activePlayerIndex: (game.activePlayerIndex + 1) % game.players.length,
    song: game.deck[0]!,
    deck: game.deck.slice(1),
    phase: 'placing',
    placement: null,
    challenges: [],
    songWinnerId: null,
    bonusAwarded: false,
  };
}

/** Songs from the same year may go in either order. */
export function isCorrectSlot(timeline: readonly GameSong[], song: GameSong, slot: Slot): boolean {
  const before = timeline[slot - 1]?.year ?? -Infinity;
  const after = timeline[slot]?.year ?? Infinity;
  return before <= song.year && song.year <= after;
}

function findWinners<S extends GameSong>(
  players: readonly Player<S>[],
  songsToWin: number,
  songsLeft: number,
): string[] {
  const longest = Math.max(...players.map(({ timeline }) => timeline.length));
  // When the songs run out, the longest timeline wins.
  if (longest < songsToWin && songsLeft > 0) return [];
  return players.filter(({ timeline }) => timeline.length === longest).map(({ id }) => id);
}

function insertByYear<S extends GameSong>(timeline: readonly S[], song: S): S[] {
  return [...timeline, song].sort((a, b) => a.year - b.year);
}

function changeTokens<S extends GameSong>(
  players: readonly Player<S>[],
  playerId: string,
  change: number,
): Player<S>[] {
  return players.map((player) =>
    player.id === playerId
      ? { ...player, tokens: Math.min(MAX_TOKENS, player.tokens + change) }
      : player,
  );
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

function requirePhase<S extends GameSong>(game: Game<S>, phase: Game<S>['phase']): void {
  if (game.phase !== phase) {
    throw new Error(`This is only possible while ${phase}, not while ${game.phase}.`);
  }
}

function requireSlot<S extends GameSong>(game: Game<S>, slot: Slot): void {
  if (!openSlots(game).includes(slot)) throw new Error('This place does not exist.');
}
export * from './types';
