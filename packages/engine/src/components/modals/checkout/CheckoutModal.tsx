// SPDX-License-Identifier: GPL-3.0-only

import { memo, useState } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiSettlementOption, ApiWalletBalance } from '../../../api/types';
import type { TabState } from '../../../global/types';

import { WALLET_ERROR_LANG_KEYS } from '../../../global/helpers/wallet';
import { selectIsWalletAvailable, selectWalletBalances } from '../../../global/selectors';
import { formatAssetAmount } from '../../../util/localization/format';

import useCurrentOrPrev from '../../../hooks/useCurrentOrPrev';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Icon from '../../common/icons/Icon';
import CardInput from '../../payment/CardInput';
import ExpiryInput from '../../payment/ExpiryInput';
import Button from '../../ui/Button';
import InputText from '../../ui/InputText';
import Spinner from '../../ui/Spinner';
import WalletAssetBadge from '../wallet/WalletAssetBadge';
import WalletReceiveScreen from '../wallet/WalletReceiveScreen';
import Control, {
  ControlAfter, ControlBefore, ControlDescription, ControlIcon, ControlLabel,
} from '@gili/layout/Control';
import Interactive from '@gili/layout/Interactive';
import Island from '@gili/layout/Island';
import Modal, { ModalCloseButton, ModalHeader, ModalTitle } from '@gili/modal/Modal';

import styles from './CheckoutModal.module.scss';

export type OwnProps = {
  modal: TabState['checkoutModal'];
};

type StateProps = {
  isWalletAvailable?: boolean;
  walletBalances?: ApiWalletBalance[];
};

const EXPIRY_PARTS = 2;

// A purchase from the backend, paid in any of the ways its checkout offers: a balance the user holds with it, a
// request any wallet can pay, a card it tokenizes, or a page of its payment provider
const CheckoutModal = ({ modal, isWalletAvailable, walletBalances }: OwnProps & StateProps) => {
  const {
    closeCheckoutModal, payCheckout, payCheckoutFromWallet, openUrl,
  } = getActions();

  const lang = useLang();
  const renderingModal = useCurrentOrPrev(modal);
  const checkout = renderingModal?.checkout;

  const [expandedOptionId, setExpandedOptionId] = useState<string>();
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');

  const isPaid = renderingModal?.status === 'paid';
  const pendingOptionId = renderingModal?.pendingOptionId;

  const handleOptionClick = useLastCallback((option: ApiSettlementOption) => {
    switch (option.kind) {
      case 'balance':
        payCheckout({ optionId: option.id });
        break;
      case 'external':
        openUrl({ url: option.url });
        setExpandedOptionId(option.id);
        break;
      default:
        setExpandedOptionId(option.id === expandedOptionId ? undefined : option.id);
    }
  });

  const handleCardSubmit = useLastCallback(() => {
    const [expiryMonth, expiryYear] = expiry.split('/');
    payCheckout({
      optionId: expandedOptionId!,
      card: {
        cardNumber: cardNumber.replace(/\s/g, ''),
        cardholder: '',
        expiryMonth: expiryMonth ?? '',
        expiryYear: expiryYear ?? '',
        cvv,
        country: '',
        zip: '',
      },
    });
  });

  const handleClose = useLastCallback(() => {
    closeCheckoutModal();
  });

  const handleCvvChange = useLastCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setCvv(e.currentTarget.value);
  });

  const canPayFromWallet = (option: Extract<ApiSettlementOption, { kind: 'request' }>) => (
    isWalletAvailable && walletBalances?.some(({ asset, rails }) => (
      asset.id === option.request.asset.id && rails.includes(option.request.rail)
    ))
  );

  function getOptionAmount(option: ApiSettlementOption) {
    switch (option.kind) {
      case 'balance':
        return option.amount;
      case 'card':
        return option.total;
      case 'request':
        return option.request.amount !== undefined
          ? { asset: option.request.asset, value: option.request.amount } : undefined;
      default:
        return undefined;
    }
  }

  function getOptionLabel(option: ApiSettlementOption) {
    switch (option.kind) {
      case 'balance':
        return lang('CheckoutPayWithBalance', { name: option.amount.asset.name ?? option.amount.asset.symbol });
      case 'card':
        return lang('CheckoutPayByCard');
      case 'request':
        return lang('CheckoutPayRequest', { name: option.request.asset.name ?? option.request.asset.symbol });
      case 'external':
        return lang('CheckoutPayExternal');
    }
  }

  function renderOption(option: ApiSettlementOption) {
    const amount = getOptionAmount(option);
    const isExpanded = option.id === expandedOptionId;
    const isPending = option.id === pendingOptionId;
    const label = getOptionLabel(option);

    return (
      <div key={option.id}>
        <Interactive
          clickable
          ripple
          disabled={Boolean(pendingOptionId) && !isPending}
          onClick={() => handleOptionClick(option)}
        >
          <Control>
            {amount ? (
              <ControlBefore>
                <WalletAssetBadge asset={amount.asset} />
              </ControlBefore>
            ) : <ControlIcon iconName={option.kind === 'external' ? 'link' : 'card'} />}
            <ControlLabel>{label}</ControlLabel>
            {amount && <ControlDescription>{formatAssetAmount(lang, amount.value, amount.asset)}</ControlDescription>}
            <ControlAfter>{isPending ? <Spinner className={styles.spinner} /> : <Icon name="next" />}</ControlAfter>
          </Control>
        </Interactive>
        {isExpanded && option.kind === 'card' && (
          <div className={styles.details}>
            <CardInput value={cardNumber} onChange={setCardNumber} />
            <div className={styles.row}>
              <ExpiryInput value={expiry} onChange={setExpiry} />
              <InputText value={cvv} label={lang('PaymentsCardCvc')} inputMode="numeric" onChange={handleCvvChange} />
            </div>
            <Button
              disabled={!cardNumber || expiry.split('/').length !== EXPIRY_PARTS || !cvv}
              isLoading={isPending}
              onClick={handleCardSubmit}
            >
              {lang('CheckoutPayAmount', { amount: formatAssetAmount(lang, option.total.value, option.total.asset) })}
            </Button>
          </div>
        )}
        {isExpanded && option.kind === 'request' && (
          <div className={styles.details}>
            <WalletReceiveScreen target={option.request.target} note={lang('CheckoutRequestNote')} />
            {canPayFromWallet(option) && (
              <Button isLoading={isPending} onClick={() => payCheckoutFromWallet({ optionId: option.id })}>
                {lang('CheckoutPayFromWallet')}
              </Button>
            )}
          </div>
        )}
        {isExpanded && option.kind === 'external' && (
          <div className={styles.note}>{lang('CheckoutExternalWaiting')}</div>
        )}
      </div>
    );
  }

  function renderContent() {
    if (renderingModal?.error && !checkout) {
      return <div className={styles.error}>{lang(WALLET_ERROR_LANG_KEYS[renderingModal.error])}</div>;
    }

    if (!checkout) {
      return <div className={styles.loading}><Spinner /></div>;
    }

    if (isPaid) {
      return (
        <div className={styles.hero}>
          <Icon name="check-filled" className={styles.success} />
          <div className={styles.title}>{checkout.title}</div>
          <div className={styles.note}>{lang('CheckoutPaid')}</div>
          <Button onClick={handleClose}>{lang('Done')}</Button>
        </div>
      );
    }

    return (
      <>
        <div className={styles.hero}>
          <div className={styles.title}>{checkout.title}</div>
          {checkout.description && <div className={styles.note}>{checkout.description}</div>}
          <div className={styles.price}>{formatAssetAmount(lang, checkout.price.value, checkout.price.asset)}</div>
        </div>
        <Island>{checkout.options.map(renderOption)}</Island>
        {renderingModal?.error && (
          <div className={styles.error}>{lang(WALLET_ERROR_LANG_KEYS[renderingModal.error])}</div>
        )}
      </>
    );
  }

  return (
    <Modal
      isOpen={Boolean(modal)}
      header={(
        <ModalHeader>
          <ModalCloseButton />
          <ModalTitle>{lang('CheckoutTitle')}</ModalTitle>
        </ModalHeader>
      )}
      width="slim"
      height="auto"
      ariaLabel={lang('CheckoutTitle')}
      onClose={handleClose}
    >
      <div className={styles.root}>{renderContent()}</div>
    </Modal>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => ({
    isWalletAvailable: selectIsWalletAvailable(global),
    walletBalances: selectWalletBalances(global),
  }),
)(CheckoutModal));
