import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

import {
  DEFAULT_SETTINGS,
  isTeamMode,
  LIMITS,
  type Settings,
  TEAM_IDS,
  type TeamId,
} from '@multi-hits/game';
import {
  CLOSE_CODES,
  PLAYER_COLOURS,
  type ClientMessage,
  type ErrorCode,
  type JukeboxStatus,
  type PlaybackProblem,
  type PlayerColour,
  type RoomView,
  type ServerMessage,
  type StartProblem,
} from '@multi-hits/protocol';

import { NotAllowedError, type Game, type GameLibrary, type Viewpoint } from './game';

/** The way back to one device. The room does not know about sockets. */
export interface Connection {
  send(message: ServerMessage): void;
  close(code: number, reason: string): void;
}

export type RoomMessage = Exclude<ClientMessage, { type: 'create' | 'join' | 'rejoin' }>;

/** Reported to the player who caused it. */
export class RoomError extends Error {
  override name = 'RoomError';
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

interface Player {
  readonly id: string;
  readonly secret: string;
  readonly name: string;
  readonly colour: PlayerColour;
  readonly canPlayMusic: boolean;
  connection: Connection | null;
  droppedAt: number;
  /** Stays true for a while after the connection drops. */
  online: boolean;
  favourites: readonly string[];
  waiting: boolean;
  wins: number;
  team: TeamId;
}

type Playback = Extract<ServerMessage, { type: 'playback' }>;

export interface RoomOptions {
  readonly library: GameLibrary;
  readonly offlineAfterMs: number;
}

const MAX_PLAYERS = Math.max(...Object.values(LIMITS.players).map(({ max }) => max));

export class Room {
  /** In order of joining. */
  private players: Player[] = [];
  private hostId = '';
  private settings: Settings = DEFAULT_SETTINGS;
  /** Whether the host chose a length. Until then it follows the number of players. */
  private ownLength = false;
  private game: Game | null = null;
  /** Whether the wins of the current game have been handed out. */
  private winsCounted = false;

  private jukeboxId: string | null = null;
  private jukebox: RoomView['jukebox'] = { status: 'idle', problem: null };
  /** The host chose to play without music, so a phone that joins does not take over. */
  private musicOff = false;
  /** Round and song for which music was started, and for which the timer was started. */
  private musicKey: string | null = null;
  private timerKey: string | null = null;
  private unsentPlayback: { to: Connection; message: Playback }[] = [];

  private activeAt: number;
  private songCount: { settings: Settings; count: number } | null = null;

  constructor(
    readonly code: string,
    private readonly options: RoomOptions,
    now: number,
  ) {
    this.activeAt = now;
  }

  get isEmpty(): boolean {
    return this.players.length === 0;
  }

  idleSince(): number {
    return this.activeAt;
  }

  /** False after leaving, being removed or connecting again elsewhere. */
  isConnected(playerId: string, connection: Connection): boolean {
    return this.find(playerId)?.connection === connection;
  }

  join(name: string, canPlayMusic: boolean, connection: Connection, now: number): string {
    // Someone who left while disconnected could not tell us. In the lobby their name is free again.
    const ghost = this.players.find(
      (player) => !player.online && nameKey(player.name) === nameKey(name),
    );
    if (ghost && !this.game && this.players.length > 1) this.remove(ghost, now);
    if (this.players.length >= MAX_PLAYERS) throw new RoomError('roomFull');
    if (this.players.some((player) => nameKey(player.name) === nameKey(name))) {
      throw new RoomError('nameTaken');
    }
    const taken = new Set(this.players.map(({ colour }) => colour));
    const player: Player = {
      id: randomBytes(8).toString('hex'),
      secret: randomBytes(24).toString('base64url'),
      name,
      colour: PLAYER_COLOURS.find((colour) => !taken.has(colour))!,
      canPlayMusic,
      connection,
      droppedAt: 0,
      online: true,
      favourites: [],
      waiting: this.game !== null,
      wins: 0,
      team: this.smallestTeam(),
    };
    this.players.push(player);
    this.activeAt = now;
    if (canPlayMusic && this.jukeboxId === null && !this.musicOff) this.giveJukebox(player.id);

    connection.send({ type: 'joined', code: this.code, secret: player.secret });
    this.update(now);
    return player.id;
  }

  /** Returns the player ID, or null when the secret is not from this room. */
  rejoin(secret: string, connection: Connection, now: number): string | null {
    const player = this.players.find((candidate) => sameSecret(candidate.secret, secret));
    if (!player) return null;

    if (player.connection !== connection) {
      player.connection?.close(CLOSE_CODES.replaced, 'Connected somewhere else');
    }
    player.connection = connection;
    this.activeAt = now;
    if (!player.online) {
      player.online = true;
      if (!player.waiting) this.game?.setOnline(player.id, true, now);
    }

    connection.send({ type: 'joined', code: this.code, secret: player.secret });
    if (player.id === this.jukeboxId) {
      this.jukebox = { status: this.musicKey ? 'connecting' : 'idle', problem: null };
      this.update(now, () => {
        // Always answered, so a phone that missed a stop does not keep playing. A command for the
        // same phone may already be waiting when returning also started a new round.
        if (this.unsentPlayback.length === 0) this.queuePlayback(this.musicKey ? 'play' : 'stop');
      });
    } else {
      // Another phone may have taken over the music while this one was away and still playing.
      if (player.canPlayMusic) this.queuePlayback('stop', player);
      this.update(now);
    }
    return player.id;
  }

  /** The connection is gone. The player only shows as offline after a while. */
  drop(playerId: string, connection: Connection, now: number): void {
    const player = this.find(playerId);
    if (player?.connection !== connection) return;
    player.connection = null;
    player.droppedAt = now;
  }

  tick(now: number): void {
    let changed = false;
    for (const player of this.players) {
      const gone =
        player.connection === null && now - player.droppedAt >= this.options.offlineAfterMs;
      if (!gone || !player.online) continue;
      changed = true;
      player.online = false;
      if (!player.waiting) this.game?.setOnline(player.id, false, now);
      if (player.id === this.jukeboxId) this.loseJukebox();
    }
    if (this.game?.tick(now)) changed = true;
    if (changed) this.update(now);
  }

  handle(playerId: string, message: RoomMessage, now: number): void {
    const player = this.find(playerId);
    if (!player) throw new RoomError('notAllowed');
    this.activeAt = now;

    switch (message.type) {
      case 'updateSettings':
        this.requireHost(player);
        if (this.game) throw new RoomError('notAllowed');
        this.ownLength ||=
          message.settings.songsToWin !== this.settings.songsToWin ||
          message.settings.rounds !== this.settings.rounds;
        this.settings = message.settings;
        break;
      case 'setFavourites':
        if (!message.songIds.every((id) => this.options.library.isSong(id))) {
          throw new RoomError('badMessage');
        }
        player.favourites = message.songIds;
        break;
      case 'setJukebox':
        this.requireHost(player);
        this.setJukebox(message.playerId);
        break;
      case 'kick':
        this.requireHost(player);
        this.kick(player, message.playerId, now);
        break;
      case 'setTeam': {
        if (message.playerId !== player.id) this.requireHost(player);
        const target = this.find(message.playerId);
        if (this.game || !target) throw new RoomError('notAllowed');
        target.team = message.team;
        break;
      }
      case 'shuffleTeams':
        this.requireHost(player);
        if (this.game) throw new RoomError('notAllowed');
        this.shuffleTeams();
        break;
      case 'start':
        this.requireHost(player);
        this.start(now);
        break;
      case 'action':
        if (!this.game) throw new RoomError('notAllowed');
        if (message.round !== this.round()) return;
        try {
          this.game.apply(player.id, message.action, this.viewpoint(player.id, now));
        } catch (error) {
          if (error instanceof NotAllowedError) throw new RoomError('notAllowed');
          throw error;
        }
        break;
      case 'jukeboxStatus':
        if (player.id !== this.jukeboxId || message.round !== this.round()) return;
        this.setStatus(message.status, message.problem ?? null, now);
        break;
      case 'playAgain':
        this.requireHost(player);
        if (!this.game) throw new RoomError('notAllowed');
        this.backToLobby();
        break;
      case 'leave':
        this.remove(player, now);
        break;
    }
    this.update(now);
  }

  close(): void {
    for (const { connection } of this.players) {
      connection?.send({ type: 'error', code: 'roomGone' });
    }
    this.players = [];
  }

  viewFor(playerId: string, now: number): RoomView {
    return {
      code: this.code,
      you: playerId,
      hostId: this.hostId,
      jukeboxId: this.jukeboxId,
      jukebox: this.jukebox,
      players: this.players.map((player) => ({
        id: player.id,
        name: player.name,
        colour: player.colour,
        online: player.online,
        canPlayMusic: player.canPlayMusic,
        favouriteCount: player.favourites.length,
        waiting: player.waiting,
        wins: player.wins,
        team: player.team,
      })),
      settings: this.settings,
      matchingSongs: this.matchingSongs(),
      startBlockedBy: this.startProblem(),
      session: this.game?.view(playerId, this.viewpoint(playerId, now)) ?? null,
    };
  }

  private find(playerId: string): Player | undefined {
    return this.players.find(({ id }) => id === playerId);
  }

  private viewpoint(playerId: string, now: number): Viewpoint {
    // Someone whose connection just dropped still shows as online, but cannot act.
    const hostOnline = Boolean(this.find(this.hostId)?.connection);
    return { now, isHost: playerId === this.hostId, hostOnline };
  }

  private isHost(player: Player): boolean {
    return player.id === this.hostId;
  }

  private requireHost(player: Player): void {
    if (!this.isHost(player)) throw new RoomError('notAllowed');
  }

  /** 0 in the lobby. */
  private round(): number {
    return this.game?.progress().round ?? 0;
  }

  private start(now: number): void {
    if (this.game || this.startProblem()) throw new RoomError('notAllowed');
    const seated = this.players.filter(({ online }) => online);
    this.game = this.options.library.start(
      this.settings,
      seated.map(({ id, name, favourites, team }) => ({ id, name, favourites, team })),
      now,
    );
    this.winsCounted = false;
    // Whoever is offline now plays again from the next game.
    for (const player of this.players) player.waiting = !player.online;
  }

  private smallestTeam(): TeamId {
    const size = (id: TeamId) => this.players.filter(({ team }) => team === id).length;
    return size('B') < size('A') ? 'B' : 'A';
  }

  /** Teams of equal size, or one player apart. Offline players do not count for that. */
  private shuffleTeams(): void {
    const drawn = this.players.map((player) => ({ player, order: randomInt(2 ** 32) }));
    drawn.sort((a, b) => a.order - b.order);
    drawn.sort((a, b) => Number(b.player.online) - Number(a.player.online));
    drawn.forEach(({ player }, index) => {
      player.team = TEAM_IDS[index % TEAM_IDS.length]!;
    });
  }

  private startProblem(): StartProblem | null {
    const { library } = this.options;
    const { mode, mix } = this.settings;
    const seated = this.players.filter(({ online }) => online);
    const { min, max } = LIMITS.players[mode];
    if (seated.length < min) return 'needMorePlayers';
    if (seated.length > max) return 'tooManyPlayers';
    if (isTeamMode(mode) && TEAM_IDS.some((id) => !seated.some(({ team }) => team === id))) {
      return 'needBothTeams';
    }
    const hasEnough = ({ favourites }: Player) => favourites.length >= LIMITS.favourites.min;
    if (mode === 'whose' && !seated.every(hasEnough)) return 'needFavourites';
    if (mix === 'taste' && !seated.some(({ favourites }) => favourites.length > 0)) {
      return 'needFavourites';
    }
    if (this.matchingSongs() < library.neededSongs(this.settings, seated.length)) {
      return 'notEnoughSongs';
    }
    if (this.jukeboxId !== null && !this.find(this.jukeboxId)?.online) return 'jukeboxOffline';
    return null;
  }

  private matchingSongs(): number {
    if (this.songCount?.settings !== this.settings) {
      this.songCount = {
        settings: this.settings,
        count: this.options.library.countSongs(this.settings),
      };
    }
    return this.songCount.count;
  }

  private backToLobby(): void {
    this.stopMusic();
    this.game = null;
    this.timerKey = null;
    for (const player of this.players) player.waiting = false;
    this.findJukebox();
  }

  private kick(host: Player, playerId: string, now: number): void {
    const target = this.find(playerId);
    if (!target || target === host) throw new RoomError('notAllowed');
    const { connection } = target;
    this.remove(target, now);
    connection?.send({ type: 'error', code: 'removed' });
  }

  private remove(player: Player, now: number): void {
    if (player.id === this.jukeboxId) {
      if (this.musicKey) this.queuePlayback('stop');
      this.jukeboxId = null;
      this.loseJukebox();
      // Nobody will report that this song plays, so don't let the timer wait for it.
      this.startTimer(now);
    }
    this.players = this.players.filter((other) => other !== player);
    if (!player.waiting) this.game?.remove(player.id, now);
    if (!this.game) this.findJukebox();
  }

  // The jukebox

  private setJukebox(playerId: string | null): void {
    const next = playerId === null ? null : this.find(playerId);
    if (next === undefined || (next && !(next.online && next.canPlayMusic))) {
      throw new RoomError('notAllowed');
    }
    if (this.musicKey && this.jukeboxId !== playerId) this.queuePlayback('stop');
    this.musicOff = playerId === null;
    this.giveJukebox(playerId);
  }

  /** Forgets which song was started, so the next update starts it on the new phone. */
  private giveJukebox(playerId: string | null): void {
    this.jukeboxId = playerId;
    this.jukebox = { status: 'idle', problem: null };
    this.musicKey = null;
  }

  /** In the lobby another phone can take over unnoticed. During a game the host decides. */
  private findJukebox(): void {
    if (this.jukeboxId !== null || this.musicOff) return;
    const next = this.players.find(({ online, canPlayMusic }) => online && canPlayMusic);
    this.giveJukebox(next?.id ?? null);
  }

  private loseJukebox(): void {
    this.jukebox = { status: 'failed', problem: 'connectionLost' };
  }

  private setStatus(status: JukeboxStatus, problem: PlaybackProblem | null, now: number): void {
    this.jukebox = { status, problem: status === 'failed' ? (problem ?? 'unknown') : null };
    if (status === 'playing') this.startTimer(now);
  }

  private startTimer(now: number): void {
    if (!this.game || this.musicKey === null || this.timerKey === this.musicKey) return;
    this.timerKey = this.musicKey;
    this.game.startTimer(now);
  }

  private queuePlayback(command: 'play' | 'stop', player = this.jukeboxPlayer()): void {
    const to = player?.connection;
    if (!to) return;
    const round = this.round();
    const uri = command === 'play' ? this.game?.song().uri : undefined;
    this.unsentPlayback.push({
      to,
      message: { type: 'playback', round, command, ...(uri === undefined ? {} : { uri }) },
    });
  }

  private jukeboxPlayer(): Player | undefined {
    return this.jukeboxId === null ? undefined : this.find(this.jukeboxId);
  }

  private stopMusic(): void {
    if (this.musicKey === null) return;
    this.queuePlayback('stop');
    this.musicKey = null;
    if (this.jukebox.status !== 'failed') this.jukebox = { status: 'idle', problem: null };
  }

  /**
   * Starts the music of a new round. The last song plays on after its reveal, until the lobby. When
   * the game ends before the reveal, the music stops.
   */
  private syncMusic(now: number): void {
    if (!this.game) return;
    const { round, isOver, isRevealed } = this.game.progress();
    if (isOver && !isRevealed) {
      this.stopMusic();
      return;
    }
    const key = `${round}:${this.game.song().id}`;
    if (key === this.musicKey) return;
    this.musicKey = key;

    if (this.jukeboxId === null) {
      this.startTimer(now);
    } else if (this.find(this.jukeboxId)?.online) {
      this.jukebox = { status: 'connecting', problem: null };
      this.queuePlayback('play');
    }
  }

  private followSuggestedLength(): void {
    if (this.game || this.ownLength) return;
    const seated = this.players.filter(({ online }) => online);
    const length = this.options.library.suggestedLength(this.settings.mode, seated.length);
    const { songsToWin, rounds } = this.settings;
    if (length.songsToWin === songsToWin && length.rounds === rounds) return;
    this.settings = { ...this.settings, ...length };
  }

  private countWins(): void {
    if (!this.game || this.winsCounted) return;
    const { isOver, winnerIds } = this.game.progress();
    if (!isOver) return;
    this.winsCounted = true;
    for (const player of this.players) if (winnerIds.includes(player.id)) player.wins += 1;
  }

  /** Brings host, length, wins and music in line with what happened, and tells everyone. */
  private update(now: number, beforeSending?: () => void): void {
    if (!this.find(this.hostId)?.online) {
      const next = this.players.find(({ online }) => online);
      this.hostId = (next ?? this.find(this.hostId) ?? this.players[0])?.id ?? '';
    }
    // Views look at the clock themselves. This way a deadline that just passed counts here as well.
    this.game?.tick(now);
    this.followSuggestedLength();
    this.countWins();
    this.syncMusic(now);
    beforeSending?.();

    const playback = this.unsentPlayback;
    this.unsentPlayback = [];
    for (const { id, connection } of this.players) {
      connection?.send({ type: 'room', room: this.viewFor(id, now) });
    }
    for (const { to, message } of playback) to.send(message);
  }
}

function nameKey(name: string): string {
  return name.normalize('NFKC').toLowerCase();
}

/** Takes equally long for every wrong secret. */
function sameSecret(a: string, b: string): boolean {
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(a), hash(b));
}
