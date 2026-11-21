import type { ApiInstantViewPage } from '../../../../api/types';
import type { IconName } from '../../../../types/icons';
import type { RegularLangKey } from '../../../../types/language';

import { getServerTime } from '../../../../util/serverTime';

// https://github.com/telegramdesktop/tdesktop/blob/3da787791f6d227f69b32bf4003bc6071d05e2ac/Telegram/SourceFiles/history/view/history_view_view_button.cpp#L51
export function getWebpageButtonLangKey(type: string | undefined, {
  auctionEndDate,
  cachedPage,
}: {
  auctionEndDate?: number;
  cachedPage?: ApiInstantViewPage;
}): RegularLangKey | undefined {
  if (cachedPage) {
    return 'ViewButtonInstantView';
  }

  switch (type) {
    case 'app_channel_request':
    case 'app_megagroup_request':
    case 'app_chat_request':
      return 'ViewButtonRequestJoin';
    case 'app_message':
      return 'ViewButtonMessage';
    case 'app_bot':
      return 'ViewButtonBot';
    case 'app_voicechat':
      return 'ViewButtonVoiceChat';
    case 'app_livestream':
      return 'ViewButtonVoiceChatChannel';
    case 'app_megagroup':
    case 'app_chat':
      return 'ViewButtonGroup';
    case 'app_channel':
      return 'ViewButtonChannel';
    case 'app_user':
      return 'ViewButtonUser';
    case 'app_botapp':
      return 'ViewButtonBotApp';
    case 'app_chatlist':
      return 'ViewChatList';
    case 'app_story':
      return 'ViewButtonStory';
    case 'app_channel_boost':
    case 'app_group_boost':
      return 'ViewButtonBoost';
    case 'app_stickerset':
      return 'ViewButtonStickerset';
    case 'app_emojiset':
      return 'ViewButtonEmojiset';
    case 'app_nft':
      return 'ViewButtonGiftUnique';
    case 'app_auction': {
      const isFinished = auctionEndDate !== undefined && auctionEndDate < getServerTime();
      return isFinished ? 'PollViewResults' : 'GiftAuctionJoin';
    }
    case 'app_aicomposetone':
      return 'ViewButtonAiStyle';
    case 'app_botinvite':
      return 'ViewButtonBotInvite';
    default:
      return undefined;
  }
}

export function getWebpageButtonIcon(type: string | undefined, {
  cachedPage,
}: {
  cachedPage?: ApiInstantViewPage;
}): IconName | undefined {
  if (cachedPage) {
    return 'boost';
  }

  if (type === 'app_auction') {
    return 'auction-filled';
  }
  return undefined;
}
