// SPDX-License-Identifier: GPL-3.0-only

import type { PeerRef, ProtocolMedia, StickerMedia } from '@laleo/protocol';

import type { MediaSpec } from './conversations';

import { getAssetSize } from '../assets';

// What the renderer draws behind each media ref: the media itself, or an avatar from its seed
export type RenderSpec = MediaSpec | { kind: 'avatar'; seed: string };

export const STICKER_SET_ID = '8001';
export const EMOJI_SET_ID = '8002';
const STICKER_SIZE = 512;
const CUSTOM_EMOJI_SIZE = 100;
const CUSTOM_EMOJI_ID_BASE = 7301;
const VOICE_BYTES_PER_SECOND = 3000;
const WAVEFORM_LENGTH = 63;
const WAVEFORM_MAX = 31;
const AVATAR_REF_PREFIX = '9';
const CHANNEL_ID_OFFSET = 10n ** 12n;

const specsByRef = new Map<string, RenderSpec>();

export function getRenderSpec(ref: string) {
  return specsByRef.get(ref);
}

// Describes a media spec as protocol media and remembers it, so `MediaPort.fetch` can render its bytes later
export function buildMedia(spec: MediaSpec): ProtocolMedia {
  specsByRef.set(spec.id, spec);

  switch (spec.kind) {
    case 'photo':
      return {
        type: 'photo', ref: spec.id, width: spec.width, height: spec.height, isSpoiler: spec.isSpoiler,
      };
    case 'video':
      return {
        type: 'video',
        ref: spec.id,
        width: spec.width,
        height: spec.height,
        duration: spec.duration,
        mimeType: 'video/mp4',
        size: getAssetSize(spec.isGif ? 'loop' : 'clip'),
        fileName: spec.isGif ? 'loop.mp4' : 'clip.mp4',
        isGif: spec.isGif,
        isRound: spec.isRound,
        isStreamable: spec.isGif ? undefined : true,
        isSilent: spec.isGif,
      };
    case 'voice':
      return {
        type: 'voice',
        ref: spec.id,
        duration: spec.duration,
        size: spec.duration * VOICE_BYTES_PER_SECOND,
        waveform: buildWaveform(spec.id),
      };
    case 'audio':
      return {
        type: 'audio',
        ref: spec.id,
        duration: spec.duration,
        size: getAssetSize('tone'),
        mimeType: 'audio/ogg',
        fileName: 'focus-tone.ogg',
        title: spec.title,
        performer: spec.performer,
      };
    case 'document':
      return {
        type: 'document', ref: spec.id, fileName: spec.fileName, size: spec.size, mimeType: spec.mimeType,
      };
    case 'emoji':
      return {
        type: 'document', ref: spec.id, fileName: 'emoji.png', size: 0, mimeType: 'image/png',
      };
    case 'sticker':
      return {
        type: 'sticker',
        ref: spec.id,
        format: 'lottie',
        width: STICKER_SIZE,
        height: STICKER_SIZE,
        emoji: spec.emoji,
        setId: STICKER_SET_ID,
      };
  }
}

// A custom emoji drawn from the glyph it stands for
export function buildCustomEmoji(emoji: string, index: number): StickerMedia {
  const ref = String(CUSTOM_EMOJI_ID_BASE + index);
  specsByRef.set(ref, { kind: 'emoji', id: ref, emoji });
  return {
    type: 'sticker',
    ref,
    format: 'static',
    width: CUSTOM_EMOJI_SIZE,
    height: CUSTOM_EMOJI_SIZE,
    emoji,
    setId: EMOJI_SET_ID,
    isEmoji: true,
  };
}

// Avatar refs and image seeds keep the values of the Phase 2 fixture, which numbered peers the way the engine does,
// so the golden screenshots stay valid
export function buildAvatar(peer: PeerRef) {
  const legacyId = getLegacyPeerId(peer);
  const ref = `${AVATAR_REF_PREFIX}${legacyId}`;
  specsByRef.set(ref, { kind: 'avatar', seed: `avatar-${legacyId}-${ref}` });
  return ref;
}

function getLegacyPeerId({ kind, id }: PeerRef) {
  switch (kind) {
    case 'user':
      return id;
    case 'group':
      return `-${id}`;
    case 'channel':
      return String(-CHANNEL_ID_OFFSET - BigInt(id));
  }
}

// A smooth, speech-like envelope that differs per message but never changes between runs
function buildWaveform(seed: string) {
  const phase = Number(seed) % 7;
  return Array.from({ length: WAVEFORM_LENGTH }, (_, index) => {
    const envelope = Math.sin((index / WAVEFORM_LENGTH) * Math.PI);
    const ripple = (Math.sin(index * 0.9 + phase) + 1) / 2;
    return Math.round(WAVEFORM_MAX * envelope * (0.35 + 0.65 * ripple));
  });
}
