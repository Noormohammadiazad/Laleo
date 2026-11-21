// SPDX-License-Identifier: GPL-3.0-only

import type {
  BrowserContext, Locator, Page, PageAssertionsToHaveScreenshotOptions,
} from '@playwright/test';
import { expect, test as base } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { FixtureControlRequest, FixtureControlResponse } from '../../../apps/web/fixture/controlChannel';

import {
  FIXTURE_CONTROL_CHANNEL_NAME, FIXTURE_DISABLE_PARAM, FIXTURE_ORDERING_PARAM,
} from '../../../apps/web/fixture/controlChannel';
import readStrings from '../../../packages/engine/src/util/data/readStrings';
import { expectNamedControls } from './accessibility';
import { clickMenuItem, waitForMenu } from './menu';

export { expect };

type LangCode = 'en' | 'fa' | 'ar';

// The same shape the app stores after a login; seeding it starts a test logged in without replaying the flow
const SESSION_STORAGE_KEY = 'account1';
const SESSION_STORAGE_VALUE = JSON.stringify({ token: 'fixture-session' });
const RE_ALLOWED_ORIGIN = /^(?:https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/|blob:|data:)/;
// Only surfaces that animate on their own are masked: Lottie stickers and icons, and video or GIF bubbles. Static
// canvases (story rings, blurred thumbnails, waveforms, the GPU-drawn background) stay in the golden, and the size
// rule below keeps any full-viewport layer unmasked.
const ANIMATED_SURFACE_SELECTOR = 'canvas.tlottie-canvas, video';
const MASK_ATTRIBUTE = 'data-e2e-mask';
const MAX_MASKED_ELEMENT_SHARE = 0.4;
// A golden that is mostly mask proves nothing, so masks may cover at most this share of the viewport in total
const MAX_MASKED_VIEWPORT_SHARE = 0.35;
const SETTLE_TIMEOUT = 15_000;
const SETTLE_PAUSE_MS = 400;
const IMAGE_WAIT_MS = 5000;
const LANGUAGE_SWITCH_MS = 3000;
const LOCALIZATION_PATH = path.resolve('packages/engine/src/assets/localization');
const STRINGS_FILES: Record<LangCode, string> = { en: 'fallback.strings', fa: 'fa.strings', ar: 'ar.strings' };
// Screens are built from two generations of row components
export const ROW = ':is(.ListItem, [data-list-row])';
const NATIVE_LANGUAGE_NAMES: Record<LangCode, string> = { en: 'English', fa: 'فارسی', ar: 'العربية' };

export type LayoutOptions = {
  // What `navigator.platform` reports. A user agent alone does not make a phone of a desktop browser: the app also
  // reads the platform, which otherwise is that of the machine the tests run on.
  navigatorPlatform: string | undefined;
};

type Fixtures = LayoutOptions & {
  isLoggedIn: boolean;
  app: AppDriver;
};

export const test = base.extend<Fixtures>({
  isLoggedIn: [true, { option: true }],
  navigatorPlatform: [undefined, { option: true }],
  // Playwright's fixture callback is named `provide` here so lint rules do not mistake it for React's `use`
  app: async ({
    page, context, isLoggedIn, isMobile, navigatorPlatform,
  }, provide, testInfo) => {
    const externalRequests = await prepareContext(context, isLoggedIn, navigatorPlatform);
    await provide(new AppDriver(page, isMobile));
    if (testInfo.status === testInfo.expectedStatus && !page.isClosed()) await expectNamedControls(page);

    if (externalRequests.length) {
      await testInfo.attach('blocked-external-requests', {
        body: [...new Set(externalRequests)].join('\n'),
        contentType: 'text/plain',
      });
    }
  },
});

// Runs stay hermetic: nothing leaves the machine, and anything that tries is recorded in the returned list. A
// logged-in context starts with the stored session the app reads on boot.
export async function prepareContext(context: BrowserContext, isLoggedIn = true, navigatorPlatform?: string) {
  const externalRequests: string[] = [];
  await context.route((url) => !RE_ALLOWED_ORIGIN.test(url.href), (route) => {
    externalRequests.push(route.request().url());
    return route.abort();
  });

  if (isLoggedIn) {
    await context.addInitScript(([key, value]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    }, [SESSION_STORAGE_KEY, SESSION_STORAGE_VALUE]);
  }

  if (navigatorPlatform) {
    // Text, because `tsx` adds helpers to functions that the page does not have
    await context.addInitScript(
      `Object.defineProperty(Navigator.prototype, 'platform', { get: () => ${JSON.stringify(navigatorPlatform)} });`,
    );
  }

  return externalRequests;
}

// Limits the tests of the enclosing `describe` to the named projects
export function runOnlyIn(...projectNames: string[]) {
  test.beforeEach(() => {
    test.skip(!projectNames.includes(test.info().project.name), `Covered by ${projectNames.join(', ')}`);
  });
}

export class AppDriver {
  private strings = readLanguage('en');

  constructor(readonly page: Page, private readonly isPhone = false) {}

  // The app's own text for a key in the current language, so that a test finds a control in any of them
  getText(key: string) {
    const text = this.strings[key];
    if (!text) throw new Error(`No string for ${key}`);
    return text;
  }

  // `disabledCapabilities` starts the memory adapter without them, for tests of disabled surfaces. `ordering` gives it
  // message ids that say nothing about their order.
  async openMain(hash = '', { disabledCapabilities, ordering }: {
    disabledCapabilities?: string[];
    ordering?: 'timestamp' | 'timeline';
  } = {}) {
    const params = [
      disabledCapabilities?.length && `${FIXTURE_DISABLE_PARAM}=${disabledCapabilities.join(',')}`,
      ordering && `${FIXTURE_ORDERING_PARAM}=${ordering}`,
    ].filter(Boolean);
    const query = params.length ? `?${params.join('&')}` : '';
    await this.page.goto(`/${query}${hash}`);
    await expect(this.page.locator('#Main')).toBeVisible({ timeout: SETTLE_TIMEOUT });
    await expect(this.chatListItems().first()).toBeVisible({ timeout: SETTLE_TIMEOUT });
    // The first sync can rebuild the list of the open chat, so a test starts after it
    await expect(this.page.locator('#ConnectionStatusOverlay, #MiddleColumn .MiddleHeader').filter({
      hasText: new RegExp(this.getText('Updating'), 'i'),
    })).toHaveCount(0, { timeout: SETTLE_TIMEOUT });
  }

  chatListItems() {
    return this.page.locator('#LeftColumn .ListItem.Chat');
  }

  chatListItem(title: string) {
    return this.chatListItems().filter({ has: this.page.locator('h3.fullName', { hasText: title }) });
  }

  async openChat(title: string) {
    await this.chatListItem(title).first().locator('.ListItem-button').click();
    await expect(this.page.locator('#MiddleColumn .MessageList .Message').first()).toBeVisible({
      timeout: SETTLE_TIMEOUT,
    });
    // Clicks during the opening transition are dropped, so the chat settles first
    await this.settle();
  }

  messages() {
    return this.page.locator('#MiddleColumn .MessageList .Message');
  }

  // Until its editor has loaded, the composer is a disabled stand-in that takes no text
  composer() {
    return this.page.locator('#editable-message-text:not([aria-disabled="true"])');
  }

  // Enter starts a new line on phones, where messages are sent with the button
  async submitComposer() {
    if (this.isPhone) {
      await this.page.locator('#MiddleColumn').getByRole('button', { name: this.getText('SendMessage') }).tap();
    } else {
      await this.page.keyboard.press('Enter');
    }
  }

  // A tap on the text opens the menu on phones, where a long press selects the message
  async openMessageMenu(message: Locator) {
    if (this.isPhone) {
      await message.locator('.text-content').tap();
    } else {
      await message.locator('.message-content').click({ button: 'right' });
    }
    await waitForMenu(this.page.locator('.MessageContextMenu').getByRole('menuitem').first());
  }

  async openMainMenu() {
    await this.page.locator('#LeftMainHeader').getByRole('button', { name: this.getText('AriaLabelOpenMenu') }).click();
    await waitForMenu(this.page.getByRole('menuitem', { name: this.getText('MenuSettings') }));
  }

  async openSettings() {
    await this.openMainMenu();
    await clickMenuItem(this.page.getByRole('menuitem', { name: this.getText('MenuSettings') }));
    await expect(this.page.locator('#Settings')).toBeVisible();
  }

  // Goes one settings screen back. While screens slide, the one that leaves still has its own back button.
  async goBackInSettings() {
    const backButton = this.page.locator('#Settings').getByRole('button', { name: this.getText('AccDescrGoBack') });
    await expect(backButton).toHaveCount(1);
    const pressedButton = await backButton.elementHandle();
    await pressedButton.click();
    await pressedButton.waitForElementState('hidden');
  }

  // Leaves settings through its back buttons; a reload could drop the settings the app saves on a throttle
  async closeSettings() {
    while (await this.page.locator('#Settings').isVisible()) await this.goBackInSettings();
    await expect(this.chatListItems().first()).toBeVisible();
  }

  async setLanguage(langCode: LangCode) {
    await this.openSettings();
    await this.page.locator(`#Settings ${ROW}`, { hasText: this.getText('Language') }).first().click();
    const option = this.page.locator('#Settings')
      .getByRole('button', { name: new RegExp(`^${NATIVE_LANGUAGE_NAMES[langCode]}`) });
    // The list slides in, and a click during the slide is dropped; the switch is retried until it takes
    await expect(async () => {
      await option.click();
      await expect(this.page.locator('html')).toHaveAttribute('lang', langCode, { timeout: LANGUAGE_SWITCH_MS });
    }).toPass({ timeout: SETTLE_TIMEOUT });
    this.strings = readLanguage(langCode);
  }

  // Waits until fonts, images and media have loaded and nothing is mid-transition. The app keeps background
  // requests alive, so network idleness is never a usable signal.
  async settle({ shouldIgnoreSpinners }: { shouldIgnoreSpinners?: true } = {}) {
    await this.page.evaluate(async (maxWaitMs) => {
      await document.fonts.ready;
      // Lazy images outside the viewport never load, so only eager ones are awaited, within a cap
      const pendingImages = [...document.images].filter((image) => !image.complete && image.loading !== 'lazy');
      await Promise.race([
        Promise.all(pendingImages.map((image) => new Promise((resolve) => {
          image.addEventListener('load', resolve, { once: true });
          image.addEventListener('error', resolve, { once: true });
        }))),
        new Promise((resolve) => {
          setTimeout(resolve, maxWaitMs);
        }),
      ]);
    }, IMAGE_WAIT_MS);
    if (!shouldIgnoreSpinners) {
      // Some spinners stay in place and only fade out, which Playwright counts as visible
      await expect(async () => {
        const count = await this.page.locator('.Spinner:visible').evaluateAll((spinners) => (
          spinners.filter((spinner) => spinner.checkVisibility({ opacityProperty: true })).length
        ));
        expect(count).toBe(0);
      }).toPass({ timeout: SETTLE_TIMEOUT });
    }
    await this.page.waitForTimeout(SETTLE_PAUSE_MS);
  }

  async snap(name: string, options: PageAssertionsToHaveScreenshotOptions & {
    extraMasks?: Locator[];
    shouldIgnoreSpinners?: true;
  } = {}) {
    const { extraMasks = [], shouldIgnoreSpinners, ...screenshotOptions } = options;
    await this.settle({ shouldIgnoreSpinners });
    await expectNamedControls(this.page);

    const maskedShare = await this.page.evaluate(([selector, attribute, maxElementShare]) => {
      const viewportArea = window.innerWidth * window.innerHeight;
      let maskedArea = 0;
      document.querySelectorAll(`[${attribute}]`).forEach((element) => element.removeAttribute(attribute));
      document.querySelectorAll(selector).forEach((element) => {
        const rect = element.getBoundingClientRect();
        const visibleWidth = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
        const visibleHeight = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
        const area = visibleWidth * visibleHeight;
        if (!area || area / viewportArea > maxElementShare) return;
        element.setAttribute(attribute, '');
        maskedArea += area;
      });
      return maskedArea / viewportArea;
    }, [ANIMATED_SURFACE_SELECTOR, MASK_ATTRIBUTE, MAX_MASKED_ELEMENT_SHARE] as const);
    expect(maskedShare, 'masked share of the viewport').toBeLessThanOrEqual(MAX_MASKED_VIEWPORT_SHARE);

    await expect(this.page).toHaveScreenshot(`${name}.png`, {
      mask: [this.page.locator(`[${MASK_ATTRIBUTE}]`), ...extraMasks],
      ...screenshotOptions,
    });
  }

  // A golden of one surface (a modal, a menu) stays stable when the screen behind it differs between runs
  async snapElement(locator: Locator, name: string, { extraMasks = [], shouldIgnoreSpinners }: {
    extraMasks?: Locator[];
    shouldIgnoreSpinners?: true;
  } = {}) {
    await this.settle({ shouldIgnoreSpinners });
    await expect(locator).toHaveScreenshot(`${name}.png`, {
      mask: [locator.locator(ANIMATED_SURFACE_SELECTOR), ...extraMasks],
    });
  }

  runEvent(name: string) {
    return this.control({ type: 'runEvent', requestId: crypto.randomUUID(), name });
  }

  async getUnimplementedMethods() {
    const response = await this.control({ type: 'getReport', requestId: crypto.randomUUID() });
    return response.type === 'report' ? response.unimplementedMethods : [];
  }

  private control(request: FixtureControlRequest) {
    return this.page.evaluate(([channelName, payload]) => new Promise<FixtureControlResponse>((resolve, reject) => {
      const channel = new BroadcastChannel(channelName);
      const timeout = setTimeout(() => {
        channel.close();
        reject(new Error(`Fixture control request timed out: ${payload.type}`));
      }, 5000);
      channel.addEventListener('message', ({ data }: MessageEvent<FixtureControlResponse>) => {
        if (data.requestId !== payload.requestId) return;
        clearTimeout(timeout);
        channel.close();
        resolve(data);
      });
      channel.postMessage(payload);
    }), [FIXTURE_CONTROL_CHANNEL_NAME, request] as const);
  }
}

function readLanguage(langCode: LangCode) {
  return readStrings(readFileSync(path.join(LOCALIZATION_PATH, STRINGS_FILES[langCode]), 'utf8'), true);
}
