import { memo } from '../../../lib/teact/teact';
import { withGlobal } from '../../../global';

import type { ApiCountryCode, ApiUser, ApiWalletBalance } from '../../../api/types';
import type { TabState } from '../../../global/types';

import { getUserFullName, WALLET_ERROR_LANG_KEYS } from '../../../global/helpers';
import { selectTabState, selectUser, selectWalletBalance } from '../../../global/selectors';
import { formatPhoneNumberWithCode } from '../../../util/phoneNumber';

import useLang from '../../../hooks/useLang';

import Avatar from '../../common/Avatar';
import GiftMoveDestination, { type GiftMoveDestinationStep } from '../../common/gift/GiftMoveDestination';
import ConfirmDialog from '../../ui/ConfirmDialog';
import Spinner from '../../ui/Spinner';
import ExpandableAssetAmount from './ExpandableAssetAmount';

import styles from './WalletMoveToGiftsDialog.module.scss';

type OwnProps = {
  isOpen: boolean;
  onConfirm: NoneToVoidFunction;
  onClose: NoneToVoidFunction;
};

const DESTINATION_PATH: GiftMoveDestinationStep[] = [
  { icon: 'user', labelKey: 'MenuMyProfile' },
  { icon: 'gift', labelKey: 'ProfileTabGifts' },
];

type StateProps = {
  currentUser?: ApiUser;
  phoneCodeList: ApiCountryCode[];
  feeBalance?: ApiWalletBalance;
  giftDeposit?: TabState['walletGiftDeposit'];
  isSending?: boolean;
};

const WalletMoveToGiftsDialog = ({
  isOpen, currentUser, phoneCodeList, feeBalance, giftDeposit, isSending, onConfirm, onClose,
}: OwnProps & StateProps) => {
  const lang = useLang();

  const { fee, error, isLoading } = giftDeposit || {};

  const isInsufficient = Boolean(fee?.value && fee.value > (feeBalance?.available ?? 0n));
  const canMove = Boolean(giftDeposit && !error && !isInsufficient);
  const isBusy = isLoading || isSending;

  const phone = currentUser?.phoneNumber && formatPhoneNumberWithCode(phoneCodeList, currentUser.phoneNumber);

  function renderStatus() {
    if (error) return lang(WALLET_ERROR_LANG_KEYS[error]);

    // Without a fee the move is free
    if (!fee?.value) return undefined;

    if (isInsufficient) return lang('WalletSendInsufficientFunds');

    return lang(
      'WalletSendNetworkFee',
      { amount: <ExpandableAssetAmount value={fee.value} asset={fee.asset} withSymbol /> },
      { withNodes: true },
    );
  }

  const status = renderStatus();

  return (
    <ConfirmDialog
      isOpen={isOpen}
      title={lang('WalletMoveToGifts')}
      text={lang('WalletMoveToGiftsText')}
      confirmLabel={(
        <>
          {lang('GiftMoveButton')}
          {isBusy && <Spinner className={styles.moveSpinner} />}
        </>
      )}
      isConfirmDisabled={!canMove || isBusy}
      confirmHandler={onConfirm}
      onClose={onClose}
    >
      {currentUser && (
        <div className={styles.account}>
          <Avatar peer={currentUser} size="medium" />
          <div className={styles.accountInfo}>
            <div className={styles.accountName}>{getUserFullName(lang, currentUser)}</div>
            {phone && <div className={styles.accountPhone}>{phone}</div>}
          </div>
        </div>
      )}
      <GiftMoveDestination path={DESTINATION_PATH} />
      <div className={styles.status}>{status}</div>
    </ConfirmDialog>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => {
    const tabState = selectTabState(global);

    return {
      currentUser: global.currentUserId ? selectUser(global, global.currentUserId) : undefined,
      phoneCodeList: global.countryList.phoneCodes,
      feeBalance: tabState.walletGiftDeposit?.fee
        && selectWalletBalance(global, tabState.walletGiftDeposit.fee.asset.id),
      giftDeposit: tabState.walletGiftDeposit,
      isSending: tabState.walletTransfer?.status === 'pending',
    };
  },
)(WalletMoveToGiftsDialog));
