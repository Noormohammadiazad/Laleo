import { memo } from '../../../lib/teact/teact';

import useLang from '../../../hooks/useLang';

import WalletReceiveScreen from './WalletReceiveScreen';
import Modal, { ModalCloseButton, ModalHeader, ModalTitle } from '@gili/modal/Modal';

import styles from './WalletAddressQrModal.module.scss';

type OwnProps = {
  isOpen: boolean;
  address: string;
  title: string;
  // Replaces the note about payments to the address
  note?: string;
  isPeer?: boolean;
  onClose: NoneToVoidFunction;
};

const WalletAddressQrModal = ({
  isOpen, address, title, note, isPeer, onClose,
}: OwnProps) => {
  const lang = useLang();

  return (
    <Modal
      isOpen={isOpen}
      header={(
        <ModalHeader className={styles.header} noMask>
          <ModalCloseButton className={styles.closeButton} />
          <ModalTitle>{title}</ModalTitle>
        </ModalHeader>
      )}
      width="slim"
      height="auto"
      dialogClassName={styles.dialog}
      noContentInlinePadding
      ariaLabel={title}
      onClose={onClose}
    >
      <WalletReceiveScreen
        target={address}
        note={note ?? lang(isPeer ? 'WalletReceivePeerNote' : 'WalletReceiveNote')}
        withLogo
        isPeer={isPeer}
      />
    </Modal>
  );
};

export default memo(WalletAddressQrModal);
