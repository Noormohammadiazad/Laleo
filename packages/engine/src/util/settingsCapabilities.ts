// SPDX-License-Identifier: GPL-3.0-only

import type { ApiCapabilities, ApiCapabilityKey, ApiPrivacyKey, ApiProfileField } from '../api/types';
import type { RegularLangKey } from '../types/language';
import { SettingsScreens } from '../types';

const SCREEN_CAPABILITIES: Partial<Record<SettingsScreens, ApiCapabilityKey>> = {
  [SettingsScreens.EditProfile]: 'profile',
  [SettingsScreens.Folders]: 'folders',
  [SettingsScreens.CustomEmoji]: 'stickers.customEmoji',
  [SettingsScreens.QuickReaction]: 'reactions',
  [SettingsScreens.DoNotTranslate]: 'translation',
  [SettingsScreens.ActiveSessions]: 'sessions',
  [SettingsScreens.ActiveWebsites]: 'webSessions',
  [SettingsScreens.PrivacyBlockedUsers]: 'blocking',
  [SettingsScreens.PrivacyMessages]: 'privacy.messages',
  [SettingsScreens.AutoDeleteMessages]: 'messaging.autoDelete',
  [SettingsScreens.TwoFaDisabled]: 'accountPassword',
  [SettingsScreens.TwoFaEnabled]: 'accountPassword',
  [SettingsScreens.Passkeys]: 'passkeys',
};

const SCREEN_PRIVACY_KEYS: Partial<Record<SettingsScreens, ApiPrivacyKey>> = {
  [SettingsScreens.PrivacyPhoneNumber]: 'phoneNumber',
  [SettingsScreens.PrivacyLastSeen]: 'lastSeen',
  [SettingsScreens.PrivacyProfilePhoto]: 'profilePhoto',
  [SettingsScreens.PrivacyBio]: 'bio',
  [SettingsScreens.PrivacyBirthday]: 'birthday',
  [SettingsScreens.PrivacyGifts]: 'gifts',
  [SettingsScreens.PrivacySavedMusic]: 'savedMusic',
  [SettingsScreens.PrivacyForwarding]: 'forwards',
  [SettingsScreens.PrivacyPhoneCall]: 'phoneCall',
  [SettingsScreens.PrivacyVoiceMessages]: 'voiceMessages',
  [SettingsScreens.PrivacyGroupChats]: 'chatInvite',
};

// Rows of a screen that need more than the screen does
const ROW_CAPABILITIES: Partial<Record<RegularLangKey, ApiCapabilityKey>> = {
  SettingsBirthday: 'profile.birthday',
  PersonalChannelTitle: 'profile.channel',
  GramEarnings: 'channelEarnings',
  ShowFolderTags: 'folders.tags',
  CreateNewFilter: 'folders.edits',
  AutodownloadPrivateChats: 'notifications',
  NotificationsForPrivateChats: 'notifications',
  MessagePreview: 'notifications',
  FilterGroups: 'notifications',
  NotificationsForGroups: 'notifications',
  FilterChannels: 'notifications',
  NotificationsForChannels: 'notifications',
  NotificationsOffline: 'notifications.push',
  PushPreviewsWhenLocked: 'notifications.push',
  ContactJoined: 'notifications.contactJoined',
  SuggestStickers: 'stickers',
  ChooseStickerMyStickerSets: 'stickers',
  ShowTranslateButton: 'translation',
  ShowTranslateChatButton: 'translation',
  TerminateAllSessions: 'sessions.termination',
  TerminateOldSessionHeader: 'sessions.lifetime',
  IfInactiveFor: 'sessions.lifetime',
  PrivacyTitle: 'privacy',
  DeleteMyAccount: 'accountDeletion',
  DeleteAccountIfAwayFor: 'accountDeletion',
  SetRecoveryEmail: 'accountPassword.recoveryEmail',
  NewChatsFromNonContacts: 'privacy.autoArchive',
  ArchiveAndMute: 'privacy.autoArchive',
  SettingsItemPrivacyPasskeys: 'passkeys',
  UploadImage: 'wallpapers.uploads',
  HideReadTime: 'privacy.readTime',
  PrivacyDisplayGiftsButton: 'gifts.acceptance',
  PrivacyAcceptedGiftTitle: 'gifts.acceptance',
  PrivacyGiftLimitedEdition: 'gifts.acceptance',
  PrivacyGiftUnlimited: 'gifts.acceptance',
  PrivacyGiftUnique: 'gifts.acceptance',
  PrivacyGiftPremiumSubscription: 'gifts.acceptance',
};

const ROW_PROFILE_FIELDS: Partial<Record<RegularLangKey, ApiProfileField>> = {
  FirstName: 'name',
  LastName: 'name',
  UserBio: 'about',
  Username: 'handle',
};

// Whether the backend supports what a settings screen, or a row of it, is for
export function getIsSettingSupported(
  capabilities: ApiCapabilities | undefined, screen: SettingsScreens, titleKey?: RegularLangKey,
) {
  const requiredKeys = [SCREEN_CAPABILITIES[screen], titleKey && ROW_CAPABILITIES[titleKey]];
  if (requiredKeys.some((key) => key && !capabilities?.[key])) return false;

  const privacyKey = SCREEN_PRIVACY_KEYS[screen];
  if (privacyKey && !capabilities?.privacyKeys?.includes(privacyKey)) return false;

  const profileField = titleKey && ROW_PROFILE_FIELDS[titleKey];
  return !profileField || Boolean(capabilities?.profileFields?.includes(profileField));
}
