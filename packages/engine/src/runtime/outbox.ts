// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolMedia } from '@laleo/protocol';

import type {
  ApiAttachment, ApiMessage, ApiOnProgress, ApiSticker, ApiUpdate, ApiVideo,
} from '../api/types';
import type { ForwardMessagesParams, SendMessageParams } from '../types';
import type { MediaRegistry } from './mediaRegistry';

import { remapMessageId } from '../util/keys/messageIdRemap';
import { buildLocalForwardedMessage, buildLocalMessage } from './localMessages';

type PendingSend = {
  chatId: string;
  localId: number;
  isScheduled?: boolean;
};

// Optimistic sends. A send has a client id, and the backend confirms it twice: by resolving `send` and by echoing
// the message with that id. Whichever comes first settles the local message; the other is dropped.
export class Outbox {
  private readonly pending = new Map<string, PendingSend>();

  private clientIdCounter = 0;

  constructor(private readonly emitUpdate: (update: ApiUpdate) => void) {}

  createLocal(params: SendMessageParams) {
    if (!params.chat) return undefined;

    const { message, poll } = buildLocalMessage({ ...params, chat: params.chat });
    this.emitUpdate({
      '@type': message.isScheduled ? 'newScheduledMessage' : 'newMessage',
      id: message.id,
      chatId: message.chatId,
      message,
      poll,
      wasDrafted: params.wasDrafted,
    });

    return message;
  }

  createLocalForwards(params: ForwardMessagesParams) {
    const {
      messages, toThreadId, wasDrafted, ...rest
    } = params;
    return messages.map((message) => {
      const localMessage = buildLocalForwardedMessage({
        ...rest, message, toThreadId: toThreadId !== undefined ? Number(toThreadId) : undefined,
      });
      this.emitUpdate({
        '@type': localMessage.isScheduled ? 'newScheduledMessage' : 'newMessage',
        id: localMessage.id,
        chatId: localMessage.chatId,
        message: localMessage,
        wasDrafted,
      });
      return localMessage;
    });
  }

  createClientId() {
    return `${Date.now().toString(36)}-${++this.clientIdCounter}`;
  }

  track(localMessage: ApiMessage) {
    const clientId = this.createClientId();
    this.pending.set(clientId, {
      chatId: localMessage.chatId, localId: localMessage.id, isScheduled: localMessage.isScheduled,
    });
    return clientId;
  }

  // Returns whether the client id belonged to a pending send of this runtime
  settle(clientId: string, message: ApiMessage) {
    const send = this.pending.get(clientId);
    if (!send) return false;

    this.pending.delete(clientId);
    this.emitUpdate({
      '@type': send.isScheduled ? 'updateScheduledMessageSendSucceeded' : 'updateMessageSendSucceeded',
      chatId: send.chatId,
      localId: send.localId,
      message,
    });
    return true;
  }

  fail(clientId: string, error: string) {
    const send = this.pending.get(clientId);
    if (!send) return;

    this.pending.delete(clientId);
    this.emitUpdate({
      '@type': 'updateMessageSendFailed', chatId: send.chatId, localId: send.localId, error,
    });
  }

  // Pending messages sit right after their chat's last message, so they move with it
  remap(chatId: string, idMap: Record<number, number>) {
    this.pending.forEach((send) => {
      if (send.chatId === chatId) send.localId = remapMessageId(idMap, send.localId);
    });
  }

  isPending(clientId: string) {
    return this.pending.has(clientId);
  }
}

// Describes an attachment the adapter has uploaded as `ref`
export function buildAttachmentMedia(attachment: ApiAttachment, ref: string): ProtocolMedia {
  const {
    filename, mimeType, size, quick, voice, audio, shouldSendAsFile, shouldSendAsSpoiler, isRoundVideo,
  } = attachment;

  if (voice) {
    return {
      type: 'voice', ref, duration: voice.duration, size, mimeType, waveform: voice.waveform,
    };
  }

  if (audio) {
    return {
      type: 'audio',
      ref,
      duration: audio.duration,
      size,
      mimeType,
      fileName: filename,
      title: audio.title,
      performer: audio.performer,
    };
  }

  if (quick && !shouldSendAsFile) {
    const isSpoiler = shouldSendAsSpoiler;
    if (mimeType.startsWith('video/')) {
      return {
        type: 'video',
        ref,
        width: quick.width,
        height: quick.height,
        duration: quick.duration ?? 0,
        mimeType,
        size,
        fileName: filename,
        isRound: isRoundVideo ? true : undefined,
        isSpoiler,
        isStreamable: true,
      };
    }

    return {
      type: 'photo', ref, width: quick.width, height: quick.height, isSpoiler,
    };
  }

  return {
    type: 'document', ref, fileName: filename, size, mimeType,
  };
}

// Media the UI picked from what it already shows, such as a sticker or a saved GIF
export function buildExistingMedia(
  media: MediaRegistry, { sticker, gif }: { sticker?: ApiSticker; gif?: ApiVideo },
): ProtocolMedia | undefined {
  if (sticker) {
    const ref = media.toRef(sticker.id);
    return ref !== undefined ? {
      type: 'sticker',
      ref,
      format: sticker.isLottie ? 'lottie' : sticker.isVideo ? 'video' : 'static',
      width: sticker.width ?? 0,
      height: sticker.height ?? 0,
      emoji: sticker.emoji,
      setId: 'id' in sticker.stickerSetInfo ? sticker.stickerSetInfo.id : undefined,
    } : undefined;
  }

  if (gif) {
    const ref = media.toRef(gif.id);
    return ref !== undefined ? {
      type: 'video',
      ref,
      width: gif.width ?? 0,
      height: gif.height ?? 0,
      duration: gif.duration,
      mimeType: gif.mimeType,
      size: gif.size,
      fileName: gif.fileName,
      isGif: true,
      isSilent: true,
    } : undefined;
  }

  return undefined;
}

export function buildUploadProgress(onProgress?: ApiOnProgress) {
  return onProgress && ((loaded: number, total: number) => onProgress(total ? loaded / total : 0));
}
