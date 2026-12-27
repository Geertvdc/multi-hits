/**
 * Two teams. A team takes the place of a player: it has the records, the tokens and the points, and
 * its members take turns to decide. Without teams, every function here is about the player itself.
 */
import type { Session, SessionMember } from './state';
import { type Mode, type SessionView, TEAM_IDS, TEAM_MODES, type TeamId } from './types';

export const TEAM_NAMES: Record<TeamId, string> = { A: 'A-side', B: 'B-side' };

export const isTeamMode = (mode: Mode): boolean => TEAM_MODES.some((other) => other === mode);

/** Modes that are played on a timeline. */
export const isTimelineMode = (mode: Mode): boolean =>
  mode === 'timeline' || mode === 'teamTimeline';

/** Modes in which one player or team at a time has something to do. */
export const takesTurns = (mode: Mode): boolean => isTimelineMode(mode) || mode === 'proveIt';

/** How many timelines or scores there are: teams count as one. */
export const contestantCount = (mode: Mode, playerCount: number): number =>
  isTeamMode(mode) ? TEAM_IDS.length : playerCount;

/**
 * Who plays for this person: their team, or they themselves. On a shared phone a team can also act
 * as a whole.
 */
export function sideOf(
  { teams }: Session,
  actorId: string | null,
  sharedDevice: boolean,
): string | null {
  if (teams.length === 0 || actorId === null) return actorId;
  const team = teams.find(
    ({ id, members }) =>
      (sharedDevice && id === actorId) || members.some((member) => member.id === actorId),
  );
  return team?.id ?? null;
}

/**
 * The member who decides for this side in this turn. Members take turns, and whoever is offline is
 * passed over.
 */
export function captainOf({ teams, settings, turn }: Session, sideId: string): string {
  const members = teams.find(({ id }) => id === sideId)?.members;
  if (!members || members.length === 0) return sideId;
  // In Timeline a team places every other song, so it changes after both teams had their turn.
  const turnsTaken = isTimelineMode(settings.mode) ? Math.floor((turn - 1) / 2) : turn - 1;
  const first = turnsTaken % members.length;
  const order = [...members.slice(first), ...members.slice(0, first)];
  return (order.find(({ offlineSince }) => offlineSince === null) ?? order[0]!).id;
}

/** Whether this person's answer is the one that counts for their side. */
export const decides = (session: Session, actorId: string, sideId: string): boolean =>
  actorId === sideId || captainOf(session, sideId) === actorId;

/** Modes in which every member answers, and the team's answer is made from all of them. */
export const everyoneAnswers = (mode: Mode): boolean => mode === 'tugOfWar';

const hasAnswered = ({ answers }: Session, id: string): boolean =>
  answers.some(({ playerId }) => playerId === id);

/** Members the team still waits for. On a shared phone the team answers once, as a whole. */
export const membersToAnswer = (session: Session, sideId: string): readonly SessionMember[] =>
  hasAnswered(session, sideId)
    ? []
    : (session.teams.find(({ id }) => id === sideId)?.members ?? []).filter(
        ({ id }) => !hasAnswered(session, id),
      );

/** Tug of war: the average year of everybody in the team who guessed, or null. */
export function teamYear({ answers, teams }: Session, sideId: string): number | null {
  const members = teams.find(({ id }) => id === sideId)?.members ?? [];
  const years = answers
    .filter(({ playerId }) => playerId === sideId || members.some(({ id }) => id === playerId))
    .map(({ answer }) => Number(answer));
  if (years.length === 0) return null;
  return Math.round(years.reduce((sum, year) => sum + year, 0) / years.length);
}

/** Changes who is in the teams. A team is only offline when all its members are. */
export function withMembers(
  session: Session,
  change: (members: readonly SessionMember[]) => readonly SessionMember[],
): Session {
  const teams = session.teams.map((team) => ({ ...team, members: change(team.members) }));
  return {
    ...session,
    teams,
    players: session.players.map((side) => {
      const since = teams
        .find(({ id }) => id === side.id)!
        .members.map(({ offlineSince }) => offlineSince);
      const isOffline = since.length > 0 && since.every((time) => time !== null);
      return { ...side, offlineSince: isOffline ? Math.max(...since) : null };
    }),
  };
}

/** Everybody who plays, whatever side they are on. */
export const peopleIn = ({
  players,
  teams,
}: Pick<SessionView, 'players' | 'teams'>): readonly {
  readonly id: string;
  readonly name: string;
  readonly online: boolean;
}[] => (teams.length > 0 ? teams.flatMap(({ members }) => members) : players);

/** The people behind `winnerIds`: every member of a team that won. */
export const winningPeople = ({
  winnerIds,
  teams,
}: Pick<SessionView, 'winnerIds' | 'teams'>): readonly string[] =>
  winnerIds.flatMap((id) => {
    const team = teams.find((other) => other.id === id);
    return team ? team.members.map((member) => member.id) : [id];
  });
