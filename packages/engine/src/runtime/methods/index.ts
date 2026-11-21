// SPDX-License-Identifier: GPL-3.0-only

import type { RuntimeMethods } from './types';

import { ACCOUNT_METHODS } from './account';
import { BOT_METHODS } from './bots';
import { CHAT_ACTION_METHODS } from './chatActions';
import { CHAT_METHODS } from './chats';
import { CONNECTION_METHODS } from './connections';
import { CONTENT_METHODS } from './content';
import { FEED_METHODS } from './feed';
import { GROUP_CALL_METHODS } from './groupCalls';
import { MANAGEMENT_METHODS } from './management';
import { MEDIA_METHODS } from './media';
import { MESSAGE_ACTION_METHODS } from './messageActions';
import { MESSAGE_METHODS } from './messages';
import { MONEY_METHODS } from './money';
import { PEOPLE_METHODS } from './people';
import { PREFERENCE_METHODS } from './preferences';
import { PROFILE_METHODS } from './profile';
import { SEARCH_METHODS } from './search';
import { SETTINGS_METHODS } from './settings';
import { STORY_METHODS } from './stories';
import { SURFACE_METHODS } from './surfaces';
import { SYMBOL_METHODS } from './symbols';
import { TOPIC_METHODS } from './topics';
import { WALLET_METHODS } from './wallet';

// The engine methods the runtime answers through the adapter; every other method resolves `undefined`
export const RUNTIME_METHODS: RuntimeMethods = {
  ...ACCOUNT_METHODS,
  ...BOT_METHODS,
  ...CHAT_ACTION_METHODS,
  ...CHAT_METHODS,
  ...CONNECTION_METHODS,
  ...CONTENT_METHODS,
  ...FEED_METHODS,
  ...GROUP_CALL_METHODS,
  ...MANAGEMENT_METHODS,
  ...MEDIA_METHODS,
  ...MESSAGE_ACTION_METHODS,
  ...MESSAGE_METHODS,
  ...MONEY_METHODS,
  ...PEOPLE_METHODS,
  ...PREFERENCE_METHODS,
  ...PROFILE_METHODS,
  ...SEARCH_METHODS,
  ...SETTINGS_METHODS,
  ...STORY_METHODS,
  ...SURFACE_METHODS,
  ...SYMBOL_METHODS,
  ...TOPIC_METHODS,
  ...WALLET_METHODS,
};
