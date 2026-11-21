import {
  memo, useEffect, useMemo, useRef,
} from '../../../lib/teact/teact';
import { getActions, getPromiseActions } from '../../../global';

import {
  selectHasLocalOnlyWalletPhrase, selectIsWalletAvailable, selectWalletMainBalance, selectWalletSavedWallets,
} from '../../../global/selectors';
import { formatAssetAmount } from '../../../util/localization/format';
import { pause } from '../../../util/schedulers';

import useSelector from '../../../hooks/data/useSelector';
import useFlag from '../../../hooks/useFlag';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import ConfirmDialog from '../../ui/ConfirmDialog';

type OwnProps = {
  isOpen: boolean;
  onClose: NoneToVoidFunction;
};

const WALLET_CHECK_TIMEOUT = 10000;

const SignOutDialog = ({ isOpen, onClose }: OwnProps) => {
  const { signOut } = getActions();

  const lang = useLang();
  const [isWalletCheckDone, markWalletCheckDone, unmarkWalletCheckDone] = useFlag();
  const walletCheckIdRef = useRef(0);
  const isWalletAvailable = useSelector(selectIsWalletAvailable);
  const hasLocalOnlyWalletPhrase = useSelector(selectHasLocalOnlyWalletPhrase);
  const mainBalance = useSelector(selectWalletMainBalance);
  const savedWallets = useSelector(selectWalletSavedWallets);
  // What the phrases on this device hold in the main asset
  const unbackedAmount = useMemo(() => {
    const asset = mainBalance?.asset;
    if (!asset) return undefined;

    const ownAmount = hasLocalOnlyWalletPhrase ? mainBalance.available : 0n;
    const value = savedWallets?.reduce((sum, { balance }) => (
      sum + (balance?.asset.id === asset.id ? balance.value : 0n)
    ), ownAmount) ?? ownAmount;

    return value > 0n ? { asset, value } : undefined;
  }, [savedWallets, mainBalance, hasLocalOnlyWalletPhrase]);
  // A wallet without this asset may still hold others or collectibles, so any wallet whose keys are
  // only on this device is warned about, as in the native desktop app
  const hasUnbackedWallet = isWalletAvailable && (hasLocalOnlyWalletPhrase || Boolean(savedWallets?.length));

  // Until the checks answer, the dialog would offer a logout that deletes the local phrases, so the button waits,
  // but no longer than `WALLET_CHECK_TIMEOUT` in case a check stalls
  const checkWallets = useLastCallback(async () => {
    const checkId = ++walletCheckIdRef.current;
    const {
      loadWalletState, loadWalletBalances, loadSavedWallets, loadWalletStaking,
    } = getPromiseActions();

    await Promise.race([
      Promise.all([loadWalletState(), loadWalletBalances(), loadSavedWallets(), loadWalletStaking()]),
      pause(WALLET_CHECK_TIMEOUT),
    ]);

    if (checkId !== walletCheckIdRef.current) return;

    markWalletCheckDone();
  });

  useEffect(() => {
    if (isOpen) {
      if (isWalletAvailable) checkWallets();
      return;
    }

    walletCheckIdRef.current++;
    unmarkWalletCheckDone();
  }, [isOpen, isWalletAvailable, checkWallets, unmarkWalletCheckDone]);

  const handleConfirm = useLastCallback(() => {
    onClose();
    signOut({ forceInitApi: true });
  });

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      confirmLabel={lang('AccountSettingsLogout')}
      confirmHandler={handleConfirm}
      confirmIsDestructive
      isConfirmLoading={isWalletAvailable && !isWalletCheckDone}
    >
      <p>
        {hasUnbackedWallet && unbackedAmount ? lang(
          'AreYouSureLogoutGrams',
          { amount: formatAssetAmount(lang, unbackedAmount.value, unbackedAmount.asset, true) },
          { withNodes: true, withMarkdown: true, renderTextFilters: ['br'] },
        ) : lang('SureLogout')}
      </p>
      {hasUnbackedWallet && !unbackedAmount && <p>{lang('WalletLogoutWarning')}</p>}
    </ConfirmDialog>
  );
};

export default memo(SignOutDialog);
