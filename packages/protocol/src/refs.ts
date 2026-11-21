// SPDX-License-Identifier: GPL-3.0-only

// The identity spaces a backend's peers live in. A `channel` is a large group, or a broadcast channel when the chat
// says `isBroadcast`; a `group` is a small group.
export type PeerKind = 'user' | 'group' | 'channel';

// A peer as the backend identifies it. Adapters only ever see their own ids; the engine maps them to its own.
export type PeerRef = {
  kind: PeerKind;
  id: string;
};

export type UserRef = {
  kind: 'user';
  id: string;
};

// `id` is the backend's message id. Its meaning for ordering depends on `AdapterManifest.ordering`.
export type MessageRef = {
  chat: PeerRef;
  id: string;
};

export type StoryRef = {
  peer: PeerRef;
  id: string;
};

// An opaque media handle chosen by the adapter. The engine passes it back to `MediaPort.fetch` unchanged.
export type MediaRef = string;
