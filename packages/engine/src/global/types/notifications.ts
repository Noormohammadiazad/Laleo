import type { ApiMessageEntity } from '../../api/types';
import type { IconName } from '../../types/icons';
import type { AdvancedLangFnParameters } from '../../util/localization';
import type { CallbackAction } from './actions';

export type ApiNotification = {
  localId: string;
  containerSelector?: string;
  type?: 'paidMessage' | undefined;
  title?: string | AdvancedLangFnParameters;
  cacheBreaker?: string;
  actionText?: string | AdvancedLangFnParameters;
  action?: CallbackAction | CallbackAction[];
  className?: string;
  duration?: number;
  disableClickDismiss?: boolean;
  shouldShowTimer?: boolean;
  icon?: IconName;
  customEmojiIconId?: string;
  shouldUseCustomIcon?: boolean;
  avatarPeerId?: string;
  dismissAction?: CallbackAction;
} & ({
  message: string;
  messageEntities?: ApiMessageEntity[];
} | {
  message: AdvancedLangFnParameters;
  messageEntities?: undefined;
});
