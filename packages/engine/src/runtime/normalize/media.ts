// SPDX-License-Identifier: GPL-3.0-only

import type {
  AudioMedia, ContactMedia, DocumentMedia, LocationMedia, ProtocolMedia, StickerMedia, VideoMedia, Wallpaper,
} from '@laleo/protocol';

import type {
  ApiAudio, ApiContact, ApiDocument, ApiLocation, ApiPhoto, ApiPhotoSize, ApiSticker, ApiVideo, ApiWallpaper,
  MediaContent,
} from '../../api/types';
import type { NormalizeContext } from './context';

// The UI picks photo sizes by these names; each is the longest side in pixels the adapter is asked for
export const PHOTO_SIZE_LIMITS: Record<string, number> = {
  s: 100, m: 320, x: 800, y: 1280, w: 2560, c: 640, u: 640,
};
const LISTED_PHOTO_SIZES = ['m', 'x', 'y'] as const;

export function buildApiMediaContent(context: NormalizeContext, media: ProtocolMedia, date: number): MediaContent {
  switch (media.type) {
    case 'photo':
      return { photo: buildApiPhoto(context, media.ref, media.width, media.height, date, media.isSpoiler) };
    case 'video':
      return { video: buildApiVideo(context, media) };
    case 'voice':
      return {
        voice: {
          mediaType: 'voice',
          id: context.media.toEngineId(media.ref),
          duration: media.duration,
          size: media.size,
          waveform: media.waveform,
        },
      };
    case 'audio':
      return { audio: buildApiAudio(context, media) };
    case 'document':
      return { document: buildApiDocument(context, media) };
    case 'sticker':
      return { sticker: buildApiSticker(context, media) };
    case 'contact':
      return {
        contact: {
          mediaType: 'contact',
          firstName: media.firstName,
          lastName: media.lastName ?? '',
          phoneNumber: media.phone,
          userId: media.user ? context.identity.toEngineId(media.user) : '',
        },
      };
    case 'location':
      return { location: buildApiLocation(media, date) };
  }
}

function buildApiLocation({
  latitude, longitude, title, address, liveUntil, heading,
}: LocationMedia, date: number): ApiLocation {
  const geo = { lat: latitude, long: longitude };
  if (liveUntil !== undefined) {
    return {
      mediaType: 'geoLive', geo, heading, period: liveUntil - date,
    };
  }

  return title !== undefined ? {
    mediaType: 'venue', geo, title, address: address ?? '', provider: '', venueId: '', venueType: '',
  } : { mediaType: 'geo', geo };
}

export function buildApiPhoto(
  context: NormalizeContext, ref: string, width: number, height: number, date: number, isSpoiler?: true,
): ApiPhoto {
  return {
    mediaType: 'photo',
    id: context.media.toEngineId(ref),
    date,
    sizes: buildPhotoSizes(width, height),
    isSpoiler,
  };
}

export function buildApiVideo(context: NormalizeContext, media: VideoMedia): ApiVideo {
  return {
    mediaType: 'video',
    id: context.media.toEngineId(media.ref),
    mimeType: media.mimeType,
    duration: media.duration,
    fileName: media.fileName ?? '',
    width: media.width,
    height: media.height,
    supportsStreaming: Boolean(media.isStreamable),
    isGif: media.isGif,
    isRound: media.isRound,
    isSpoiler: media.isSpoiler,
    noSound: media.isSilent,
    size: media.size,
    previewPhotoSizes: buildPhotoSizes(media.width, media.height),
  };
}

export function buildApiAudio(context: NormalizeContext, media: AudioMedia): ApiAudio {
  return {
    mediaType: 'audio',
    id: context.media.toEngineId(media.ref),
    size: media.size,
    mimeType: media.mimeType,
    fileName: media.fileName ?? '',
    duration: media.duration,
    title: media.title,
    performer: media.performer,
  };
}

export function buildApiWallpaper(
  context: NormalizeContext, {
    id, media, isPattern, colors = [], intensity, isDark, isOwn,
  }: Wallpaper,
): ApiWallpaper {
  const [backgroundColor, secondBackgroundColor, thirdBackgroundColor, fourthBackgroundColor] = colors;
  return {
    slug: id,
    document: media && buildApiDocument(context, media),
    isPattern,
    isDark,
    isCreator: isOwn,
    // The screen leaves out patterns that are neither the user's nor marked so
    isDefault: isPattern && !isOwn,
    settings: colors.length ? {
      backgroundColor, secondBackgroundColor, thirdBackgroundColor, fourthBackgroundColor, intensity,
    } : undefined,
  };
}

export function buildApiDocument(context: NormalizeContext, media: DocumentMedia): ApiDocument {
  return {
    mediaType: 'document',
    id: context.media.toEngineId(media.ref),
    fileName: media.fileName,
    size: media.size,
    mimeType: media.mimeType,
  };
}

export function buildApiSticker(context: NormalizeContext, media: StickerMedia): ApiSticker {
  return {
    mediaType: 'sticker',
    id: context.media.toEngineId(media.ref),
    stickerSetInfo: media.setId !== undefined
      ? { id: media.setId }
      : { isMissing: true },
    emoji: media.emoji,
    isCustomEmoji: media.isEmoji,
    shouldUseTextColor: media.isTinted,
    isLottie: media.format === 'lottie',
    isVideo: media.format === 'video',
    width: media.width,
    height: media.height,
  };
}

export function buildContactMedia(
  context: NormalizeContext, {
    firstName, lastName, phoneNumber, userId,
  }: ApiContact,
): ContactMedia {
  const user = userId ? context.identity.toPeerRef(userId) : undefined;
  return {
    type: 'contact',
    phone: phoneNumber,
    firstName,
    lastName: lastName || undefined,
    user: user?.kind === 'user' ? { kind: 'user', id: user.id } : undefined,
  };
}

export function buildPhotoSizes(width: number, height: number): ApiPhotoSize[] {
  return LISTED_PHOTO_SIZES.map((type) => ({ type, ...fitInto(width, height, PHOTO_SIZE_LIMITS[type]) }));
}

function fitInto(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
