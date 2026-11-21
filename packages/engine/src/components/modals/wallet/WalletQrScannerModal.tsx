// SPDX-License-Identifier: GPL-3.0-only

import { memo, useState } from '../../../lib/teact/teact';
import { getActions } from '../../../global';

import { scanQrCode } from '../../../util/qrCode/scanQrCode';
import { openSystemFilesDialog } from '../../../util/systemFilesDialog';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';
import useQrScanner from '../../../hooks/useQrScanner';

import Button from '../../ui/Button';
import Modal, {
  ModalCloseButton, ModalHeader, ModalTitle,
} from '@gili/modal/Modal';

import styles from './WalletQrScannerModal.module.scss';

type OwnProps = {
  isOpen: boolean;
  onScan: (text: string) => void;
  onClose: NoneToVoidFunction;
};

const WalletQrScannerModal = ({ isOpen, onScan, onClose }: OwnProps) => {
  const { showNotification } = getActions();

  const lang = useLang();
  // The dialog renders its content after it opens, and the camera waits for the element
  const [video, setVideo] = useState<HTMLVideoElement>();

  const handleScan = useLastCallback((text: string) => {
    onScan(text.trim());
    onClose();
  });

  const hasCameraError = useQrScanner(video, isOpen, handleScan);

  const handleFile = useLastCallback(async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;

    const text = await createImageBitmap(file).then(scanQrCode).catch(() => undefined);
    if (text) {
      handleScan(text);
    } else {
      showNotification({ message: { key: 'WalletScanQrNotFound' } });
    }
  });

  const handleChooseImage = useLastCallback(() => {
    openSystemFilesDialog('image/*', handleFile, true);
  });

  return (
    <Modal
      isOpen={isOpen}
      header={(
        <ModalHeader>
          <ModalCloseButton />
          <ModalTitle>{lang('WalletScanQr')}</ModalTitle>
        </ModalHeader>
      )}
      width="slim"
      height="auto"
      contentClassName={styles.content}
      ariaLabel={lang('WalletScanQr')}
      onClose={onClose}
    >
      <div className={styles.viewfinder}>
        <video ref={setVideo} className={styles.video} muted playsInline disablePictureInPicture />
      </div>
      <p className={styles.hint}>{lang(hasCameraError ? 'WalletScanQrNoCamera' : 'WalletScanQrHint')}</p>
      <Button isText onClick={handleChooseImage}>{lang('WalletScanQrImage')}</Button>
    </Modal>
  );
};

export default memo(WalletQrScannerModal);
