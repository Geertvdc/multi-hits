export type SignInProblem = 'notInstalled' | 'cancelled' | 'offline' | 'unknown';

export type SignInResult =
  | { readonly ok: true; readonly token: string }
  | { readonly ok: false; readonly problem: SignInProblem };

/** Permission to read the player's favourite artists. Says nothing about playing music. */
export interface TopArtistsAccess {
  /** False in a browser. */
  readonly available: boolean;
  /** May briefly open Spotify. Never rejects. */
  signIn(): Promise<SignInResult>;
  /** Makes the next `signIn` ask Spotify again, after the token was refused. */
  forget(): void;
}
