import { memo, useMemo } from '../../../lib/teact/teact';

import type { TableAboutData } from '../common/TableAboutModal';

import { selectHasWalletKeys } from '../../../global/selectors';

import useSelector from '../../../hooks/data/useSelector';
import useLang from '../../../hooks/useLang';

import ParticlesHeader from '../common/ParticlesHeader';
import TableAboutModal from '../common/TableAboutModal';
import { WALLET_FEATURES } from './WalletFeatures';
import WalletTermsNotice from './WalletTermsNotice';

import styles from './WalletHowItWorksModal.module.scss';

type OwnProps = {
  isOpen: boolean;
  onClose: NoneToVoidFunction;
};

const WalletHowItWorksModal = ({ isOpen, onClose }: OwnProps) => {
  const lang = useLang();
  const hasKeys = useSelector(selectHasWalletKeys);

  const listItemData = useMemo(() => WALLET_FEATURES.map(([icon, titleKey, textKey]) => (
    [icon, lang(titleKey), lang(textKey)]
  )) satisfies TableAboutData, [lang]);

  const header = useMemo(() => (
    <ParticlesHeader
      model="diamond-3d"
      color="blue"
      title={lang('WalletHowItWorksTitle')}
      description={hasKeys ? lang('WalletHowItWorksSubtitle') : undefined}
      className={styles.header}
    />
  ), [lang, hasKeys]);

  const footer = useMemo(() => <WalletTermsNotice className={styles.terms} />, []);

  return (
    <TableAboutModal
      isOpen={isOpen}
      listItemData={listItemData}
      header={header}
      footer={footer}
      buttonText={lang('WalletHowItWorksDone')}
      isNativeDialog
      onClose={onClose}
    />
  );
};

export default memo(WalletHowItWorksModal);
