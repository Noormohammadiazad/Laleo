// SPDX-License-Identifier: GPL-3.0-only

export const DESKTOP = { viewport: { width: 1280, height: 800 } };
// The app reads the platform before the user agent. Without `navigatorPlatform` a phone would count as a Mac or as
// Android, depending on the machine that runs the tests, and Enter, taps and transitions would differ.
export const PHONE = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) '
    + 'Chrome/140.0.0.0 Mobile Safari/537.36',
  navigatorPlatform: 'Linux armv81',
};
