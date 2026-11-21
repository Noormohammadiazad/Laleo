// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useState } from '../lib/teact/teact';

import { scanQrCode } from '../util/qrCode/scanQrCode';
import useLastCallback from './useLastCallback';

const SCAN_INTERVAL_MS = 200;

// Shows the camera in `video` while active, and passes on the text of the first QR code it sees
export default function useQrScanner(
  video: HTMLVideoElement | undefined, isActive: boolean, onScan: (text: string) => void,
) {
  const [hasCameraError, setHasCameraError] = useState(false);
  const handleScan = useLastCallback(onScan);

  useEffect(() => {
    if (!isActive || !video) return undefined;

    let stream: MediaStream | undefined;
    let timeout: number | undefined;
    let isStopped = false;

    function stop() {
      isStopped = true;
      clearTimeout(timeout);
      stream?.getTracks().forEach((track) => track.stop());
    }

    async function scan() {
      // A frame that cannot be read yet is skipped
      const text = await scanQrCode(video!).catch(() => undefined);
      if (isStopped) return;

      if (text) {
        stop();
        handleScan(text);
        return;
      }

      timeout = window.setTimeout(scan, SCAN_INTERVAL_MS);
    }

    async function start() {
      setHasCameraError(false);
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (isStopped) {
          stop();
          return;
        }

        video!.srcObject = stream;
        await video!.play();
        void scan();
      } catch (err) {
        if (!isStopped) setHasCameraError(true);
      }
    }

    void start();

    return stop;
  }, [isActive, video]);

  return hasCameraError;
}
