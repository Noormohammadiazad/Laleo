import { memo, useEffect, useMemo } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiStarsAmount, ApiTonAmount, ApiWalletBalance } from '../../../api/types';
import { SettingsScreens } from '../../../types';

import {
  FAQ_URL, PRIVACY_URL, TON_CURRENCY_CODE,
} from '../../../config';
import { formatStarsAmount } from '../../../global/helpers/payments';
import { getWalletFiatTotal } from '../../../global/helpers/wallet';
import {
  selectCapability,
  selectIsCurrentUserFrozen,
  selectIsGiveawayGiftsPurchaseAvailable,
  selectIsPremiumPurchaseBlocked,
  selectIsWalletAvailable,
  selectWalletBalances,
} from '../../../global/selectors';
import { IS_ANDROID, IS_IOS } from '../../../util/browser/windowEnvironment';
import buildClassName from '../../../util/buildClassName';
import { formatAssetAmount, formatStarsAsIcon, formatTonAsIcon } from '../../../util/localization/format';

import useAppLayout from '../../../hooks/useAppLayout';
import useCapability from '../../../hooks/useCapability';
import useHistoryBack from '../../../hooks/useHistoryBack';
import useLang from '../../../hooks/useLang';

import NewBadge from '../../common/NewBadge';
import ChatExtra from '../../common/profile/ChatExtra';
import ProfileInfo from '../../common/profile/ProfileInfo';
import Island from '../../gili/layout/Island';
import Row, { RowDividerInset, RowIcon } from '../../gili/layout/Row';

import styles from './SettingsMain.module.scss';

type OwnProps = {
  isActive?: boolean;
  onReset: () => void;
};

type StateProps = {
  sessionCount: number;
  hasSessions?: boolean;
  hasCredits?: boolean;
  hasSupport?: boolean;
  currentUserId?: string;
  canBuyPremium?: boolean;
  isGiveawayAvailable?: boolean;
  isWalletAvailable?: boolean;
  isCurrentUserFrozen?: boolean;
  walletBalances?: ApiWalletBalance[];
  starsBalance?: ApiStarsAmount;
  tonBalance?: ApiTonAmount;
};

const SettingsMain = ({
  isActive,
  currentUserId,
  sessionCount,
  hasSessions,
  hasCredits,
  hasSupport,
  canBuyPremium,
  isGiveawayAvailable,
  isWalletAvailable,
  isCurrentUserFrozen,
  walletBalances,
  starsBalance,
  tonBalance,
  onReset,
}: OwnProps & StateProps) => {
  const {
    loadMoreProfilePhotos,
    loadWalletBalances,
    openPremiumModal,
    openUrl,
    openGiftRecipientPicker,
    openGiftMarket,
    openStarsBalanceModal,
    openWalletModal,
    openSettingsScreen,
    openSettingsConfirmation,
  } = getActions();

  const lang = useLang();
  const hasProfile = useCapability('profile');
  const hasFolders = useCapability('folders');
  const hasStickers = useCapability('stickers');
  const hasReactions = useCapability('reactions');

  const { isMobile } = useAppLayout();
  const isMobileDevice = isMobile && (IS_IOS || IS_ANDROID);

  useEffect(() => {
    if (currentUserId) {
      loadMoreProfilePhotos({ peerId: currentUserId, isPreload: true });
    }
  }, [currentUserId]);

  useEffect(() => {
    if (isActive && isWalletAvailable && !isCurrentUserFrozen) {
      loadWalletBalances();
    }
  }, [isActive, isWalletAvailable, isCurrentUserFrozen]);

  const walletFiatTotal = useMemo(() => getWalletFiatTotal(walletBalances), [walletBalances]);

  useHistoryBack({
    isActive,
    onBack: onReset,
  });

  return (
    <div className={buildClassName(styles.root, 'settings-main-scroll', 'custom-scroll')}>
      <div className={styles.selfProfile}>
        {currentUserId && (
          <ProfileInfo
            peerId={currentUserId}
            isActive={Boolean(isActive)}
            canPlayVideo={Boolean(isActive)}
            isForSettings
          />
        )}
        {currentUserId && (
          <ChatExtra
            chatOrUserId={currentUserId}
            isInSettings
          />
        )}
      </div>
      <div className={styles.menuSection}>
        {isWalletAvailable && (
          <Island>
            <Row
              before={<RowIcon name="cash-circle-filled" color="blue" />}
              title={lang('WalletMenuItem')}
              after={walletFiatTotal && (
                <span className="settings-item__current-value">
                  {formatAssetAmount(lang, walletFiatTotal.value, walletFiatTotal.asset)}
                </span>
              )}
              dividerInset={RowDividerInset.IconCompact}
              onClick={() => openWalletModal()}
            />
          </Island>
        )}

        <Island>
          <Row
            isHidden={!hasProfile}
            before={<RowIcon name="account-filled" color="blue" />}
            title={lang('SettingsAccount')}
            subtitle={lang('SettingsAccountDesc')}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openSettingsScreen({ screen: SettingsScreens.EditProfile })}
            testId="settings-account"
          />

          <Row
            before={<RowIcon name="settings-filled" color="orange" />}
            title={lang('AppGeneralSettingsViewController')}
            subtitle={lang('SettingsGeneralDesc')}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openSettingsScreen({ screen: SettingsScreens.General })}
            testId="settings-general"
          />

          <Row
            before={<RowIcon name="notifications-filled" color="red" />}
            title={lang('Notifications')}
            subtitle={lang('SettingsNotificationsDesc')}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openSettingsScreen({ screen: SettingsScreens.Notifications })}
            testId="settings-notifications"
          />

          <Row
            before={<RowIcon name="lock-filled" color="gray" />}
            title={lang('PrivacySettings')}
            subtitle={lang('SettingsPrivacyDesc')}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openSettingsScreen({ screen: SettingsScreens.Privacy })}
            testId="settings-privacy"
          />

          <Row
            before={<RowIcon name="piechart-filled" color="green" />}
            title={lang('DataSettings')}
            subtitle={lang('SettingsDataDesc')}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openSettingsScreen({ screen: SettingsScreens.DataStorage })}
            testId="settings-data"
          />

          <Row
            isHidden={!hasFolders}
            before={<RowIcon name="folder-filled" color="blue" />}
            title={lang('Filters')}
            subtitle={lang('SettingsFoldersDesc')}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openSettingsScreen({ screen: SettingsScreens.Folders })}
            testId="settings-folders"
          />

          <Row
            before={<RowIcon name="animations-filled" color="purple" />}
            title={lang('MenuAnimations')}
            subtitle={lang('SettingsPerformanceDesc')}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openSettingsScreen({ screen: SettingsScreens.Performance })}
            testId="settings-animations"
          />

          <Row
            isHidden={!hasStickers && !hasReactions}
            before={<RowIcon name="smile-filled" color="pink" />}
            title={lang('MenuStickers')}
            subtitle={lang('SettingsStickersDesc')}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openSettingsScreen({ screen: SettingsScreens.Stickers })}
            testId="settings-stickers"
          />

          <Row
            before={<RowIcon name="web-filled" color="purple" />}
            title={lang('Language')}
            subtitle={lang('SettingsLanguageDesc', { language: lang.languageInfo?.nativeName || lang.rawCode })}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openSettingsScreen({ screen: SettingsScreens.Language })}
            testId="settings-language"
          />

          {!isMobileDevice && (
            <Row
              before={<RowIcon name="keyboard-filled" color="gray" />}
              title={lang('KeyboardShortcuts')}
              subtitle={lang('KeyboardShortcutsDesc')}
              dividerInset={RowDividerInset.IconCompact}
              onClick={() => openSettingsScreen({ screen: SettingsScreens.KeyboardShortcuts })}
            />
          )}

          <Row
            isHidden={!hasSessions}
            before={<RowIcon name="devices-filled" color="blue" />}
            title={lang('SessionsTitle')}
            subtitle={lang('SettingsSessionsDesc')}
            after={sessionCount > 0 ? lang.number(sessionCount) : undefined}
            afterClassName="settings-item__current-value"
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openSettingsScreen({ screen: SettingsScreens.ActiveSessions })}
            testId="settings-sessions"
          />
        </Island>

        <Island>
          {canBuyPremium && (
            <Row
              before={<RowIcon name="star" color="premium" />}
              title={lang('AppPremium')}
              dividerInset={RowDividerInset.IconCompact}
              onClick={() => openPremiumModal()}
              testId="settings-premium"
            />
          )}

          <Row
            isHidden={!hasCredits}
            before={<RowIcon name="stars-filled" color="orange" />}
            title={lang('MenuStars')}
            after={Boolean(starsBalance) && (
              <span className="settings-item__current-value">
                {formatStarsAsIcon(lang, formatStarsAmount(lang, starsBalance), {
                  asFont: true,
                  withIconLast: true,
                  className: styles.balanceStar,
                })}
              </span>
            )}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openStarsBalanceModal({})}
          />

          <Row
            isHidden={!tonBalance}
            before={<RowIcon name="earnings" color="blue" />}
            title={lang('GramEarnings')}
            after={tonBalance && (
              <span className="settings-item__current-value">
                {formatTonAsIcon(lang, tonBalance.amount, {
                  withIconLast: true,
                  className: styles.balanceGem,
                })}
              </span>
            )}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openStarsBalanceModal({ currency: TON_CURRENCY_CODE })}
          />

          {isGiveawayAvailable && (
            <Row
              before={<RowIcon name="market" color="blue" />}
              title={(
                <span className={styles.titleWithBadge}>
                  {lang('GiftMarket')}
                  <NewBadge className={styles.newBadge} />
                </span>
              )}
              dividerInset={RowDividerInset.IconCompact}
              onClick={() => openGiftMarket()}
            />
          )}

          {isGiveawayAvailable && (
            <Row
              before={<RowIcon name="gift-filled" color="orange" />}
              title={lang('MenuSendGift')}
              dividerInset={RowDividerInset.IconCompact}
              onClick={() => openGiftRecipientPicker()}
            />
          )}
        </Island>

        <Island>
          <Row
            isHidden={!hasSupport}
            before={<RowIcon name="support-filled" color="red" />}
            title={lang('AskAQuestion')}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openSettingsConfirmation({ confirmation: 'askQuestion' })}
          />
          <Row
            before={<RowIcon name="help-filled" color="blue" />}
            title={lang('MenuAppFaq')}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openUrl({ url: FAQ_URL })}
          />
          <Row
            before={<RowIcon name="privacy-policy-filled" color="green" />}
            title={lang('MenuPrivacyPolicy')}
            dividerInset={RowDividerInset.IconCompact}
            onClick={() => openUrl({ url: PRIVACY_URL })}
          />
        </Island>
      </div>
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => {
    const { currentUserId } = global;
    const isGiveawayAvailable = selectIsGiveawayGiftsPurchaseAvailable(global) && selectCapability(global, 'gifts');
    const starsBalance = global.stars?.balance;
    const tonBalance = global.ton?.balance;

    return {
      sessionCount: global.activeSessions.orderedHashes.length,
      hasSessions: selectCapability(global, 'sessions'),
      hasCredits: selectCapability(global, 'credits'),
      hasSupport: global.capabilities?.hasSupport,
      currentUserId,
      canBuyPremium: !selectIsPremiumPurchaseBlocked(global),
      isGiveawayAvailable,
      isWalletAvailable: selectIsWalletAvailable(global),
      isCurrentUserFrozen: selectIsCurrentUserFrozen(global),
      walletBalances: selectWalletBalances(global),
      starsBalance,
      tonBalance,
    };
  },
)(SettingsMain));
