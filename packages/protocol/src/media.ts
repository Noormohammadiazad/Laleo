// SPDX-License-Identifier: GPL-3.0-only

import type { MediaRef, UserRef } from './refs';

// Every file names its bytes with a `MediaRef`. Width and height are the intrinsic size; the engine asks
// `MediaPort.fetch` for smaller still images when it needs previews.

export type PhotoMedia = {
  type: 'photo';
  ref: MediaRef;
  width: number;
  height: number;
  isSpoiler?: true;
};

export type VideoMedia = {
  type: 'video';
  ref: MediaRef;
  width: number;
  height: number;
  // Seconds
  duration: number;
  mimeType: string;
  size: number;
  fileName?: string;
  // A short silent loop, shown like an animation
  isGif?: true;
  // A round video note
  isRound?: true;
  isSpoiler?: true;
  // The bytes can be fetched by range, so playback starts before the whole file arrives
  isStreamable?: true;
  isSilent?: true;
};

export type VoiceMedia = {
  type: 'voice';
  ref: MediaRef;
  duration: number;
  size: number;
  mimeType?: string;
  // Amplitudes from 0 to 31, evenly spaced over the duration
  waveform?: number[];
};

export type AudioMedia = {
  type: 'audio';
  ref: MediaRef;
  duration: number;
  size: number;
  mimeType: string;
  fileName?: string;
  title?: string;
  performer?: string;
};

export type DocumentMedia = {
  type: 'document';
  ref: MediaRef;
  fileName: string;
  size: number;
  mimeType: string;
};

export type StickerMedia = {
  type: 'sticker';
  ref: MediaRef;
  // `lottie` bytes are gzipped Lottie JSON, `video` bytes are WebM, `static` bytes are an image
  format: 'lottie' | 'video' | 'static';
  width: number;
  height: number;
  emoji?: string;
  // The `ProtocolStickerSet.id` of the set it belongs to
  setId?: string;
  // A custom emoji: a picture of the size of text, which stands for `emoji` in texts, reactions, topic icons and
  // emoji statuses
  isEmoji?: true;
  // Drawn in the color of the text around it
  isTinted?: true;
};

export type ContactMedia = {
  type: 'contact';
  firstName: string;
  lastName?: string;
  phone: string;
  // When the backend knows them
  user?: UserRef;
};

export type LocationMedia = {
  type: 'location';
  latitude: number;
  longitude: number;
  // A place with a name
  title?: string;
  address?: string;
  // The position changes until then
  liveUntil?: number;
  // Degrees, with 0 for north
  heading?: number;
};

// What a message can carry besides a file
export type AttachedMedia = ContactMedia | LocationMedia;

export type FileMedia = PhotoMedia | VideoMedia | VoiceMedia | AudioMedia | DocumentMedia | StickerMedia;

export type ProtocolMedia = FileMedia | AttachedMedia;
