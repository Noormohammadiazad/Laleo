// SPDX-License-Identifier: GPL-3.0-only

import type {
  LaleoAdapter, ProtocolErrorInfo, ProtocolUpdate, RegistrationProfile,
} from '@laleo/protocol';

// What travels between the adapter and the server: JSON text frames over one WebSocket, and media over HTTP.
//
// The entities on the wire are those of `@laleo/protocol`, seen by the signed-in user. A request names a method of a
// port, and the server answers it for that user. Files have addresses of their own (`MEDIA_PATH`), so that they load in
// ranges and do not hold up messages.

export const WIRE_PROTOCOL = 'laleo.v1';
export const SOCKET_PATH = 'socket';
export const MEDIA_PATH = 'media';
// The server closes a socket with it when the session of the socket has ended
export const CLOSE_SESSION_ENDED = 4001;

// The methods of the ports that the server implements; nothing else can be called
export const REMOTE_METHODS = {
  account: ['self', 'sessions', 'endSession', 'endOtherSessions', 'setOnline'],
  peers: ['users', 'resolve', 'full', 'commonChats'],
  chats: ['list', 'full', 'entry'],
  messages: ['history', 'byIds', 'send', 'markRead', 'edit', 'delete', 'clear'],
  search: ['messages', 'global', 'peers'],
  typing: ['send'],
  reactions: ['catalog', 'suggested', 'forgetRecent', 'set', 'reactors'],
  contacts: ['list'],
} as const satisfies { [K in keyof LaleoAdapter]?: readonly (keyof NonNullable<LaleoAdapter[K]>)[] };

export type RemotePortName = keyof typeof REMOTE_METHODS;
export type RemotePorts = {
  [K in RemotePortName]: Required<Pick<
    NonNullable<LaleoAdapter[K]>, (typeof REMOTE_METHODS)[K][number] & keyof NonNullable<LaleoAdapter[K]>
  >>;
};

// Requests besides those of the ports: they start a connection, keep it alive and sign in
export type SessionMethods = {
  // The first request on every socket. `after` is the last `seq` the adapter has seen.
  hello(query: { token?: string; after?: number }): Hello;
  ping(): { time: number };
  requestCode(query: { phone: string }): { length: number };
  // `isRegistrationNeeded`: the code is right, and `register` with the same code makes the account
  signIn(query: { phone: string; code: string }): SignedIn | { isRegistrationNeeded: true };
  register(query: { phone: string; code: string; profile: RegistrationProfile }): SignedIn;
  signOut(): void;
};

export type Hello = {
  // The server's clock, in seconds
  time: number;
  // The number of the user's last event, for signed-in sockets
  seq?: number;
  // Events since `after`, or `isGapTooLong` when the server no longer has them all
  missed?: EventFrame[];
  isGapTooLong?: true;
};

export type SignedIn = { token: string; seq: number };

export type RequestFrame = { id: number; method: string; args: unknown[] };
export type ResponseFrame = { id: number; result?: unknown; error?: ProtocolErrorInfo };
// Events that matter later have a `seq`, which grows by one for each user; typing and presence have none
export type EventFrame = { seq?: number; updates: ProtocolUpdate[] };
export type ServerFrame = ResponseFrame | EventFrame;
