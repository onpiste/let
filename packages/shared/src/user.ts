/** The signed-in account, as returned by `GET /auth/me`. */
export type User = {
  /** Google's stable account id (`sub`). */
  id: string;
  email: string;
  name: string;
  picture: string | null;
};

/** Body of `POST /auth/token` (see `NATIVE_AUTH_PARAMS`). */
export type NativeTokenRequest = {
  code: string;
  codeVerifier: string;
};

/** Body of `POST AUTH_ROUTES.ticket`. */
export type SocketTicket = {
  ticket: string;
  /** Unix seconds; a ticket lasts about a minute. */
  expiresAt: number;
};

/** The query parameter a WebSocket upgrade carries a `SocketTicket` in. */
export const SOCKET_TICKET_PARAM = "ticket";

export type NativeTokenResponse = {
  token: string;
  /** Unix seconds; sign in again after this. */
  expiresAt: number;
  user: User;
};
