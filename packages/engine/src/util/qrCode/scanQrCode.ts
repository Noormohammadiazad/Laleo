// SPDX-License-Identifier: GPL-3.0-only

// The part of the Shape Detection API that reads QR codes. TypeScript has no types for it.
type BarcodeDetectorInstance = {
  detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]>;
};
type BarcodeDetectorClass = {
  new(options: { formats: string[] }): BarcodeDetectorInstance;
  getSupportedFormats(): Promise<string[]>;
};

declare global {
  interface Window {
    BarcodeDetector?: BarcodeDetectorClass;
  }
}

const QR_FORMAT = 'qr_code';

let detector: BarcodeDetectorInstance | undefined;
let supportPromise: Promise<boolean> | undefined;

// Some browsers have the API without a decoder behind it
export function getCanScanQrCode() {
  supportPromise ||= window.BarcodeDetector
    ? window.BarcodeDetector.getSupportedFormats().then((formats) => formats.includes(QR_FORMAT), () => false)
    : Promise.resolve(false);

  return supportPromise;
}

// The text of the first code in the picture
export async function scanQrCode(source: ImageBitmapSource) {
  detector ||= new window.BarcodeDetector!({ formats: [QR_FORMAT] });
  const [code] = await detector.detect(source);

  return code?.rawValue || undefined;
}
