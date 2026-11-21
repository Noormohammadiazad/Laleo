// SPDX-License-Identifier: GPL-3.0-only

import type { Locator } from '@playwright/test';

import { expect, runOnlyIn, test } from './support/app';

const MENU_ITEM = '.Menu .MenuItem';

test.describe('keyboard', () => {
  runOnlyIn('desktop-light');

  for (const langCode of ['en', 'fa', 'ar'] as const) {
    test(`menus, dialogs and chats work without a pointer (${langCode})`, async ({ app, page }) => {
      await app.openMain();
      if (langCode !== 'en') {
        await app.setLanguage(langCode);
        await app.closeSettings();
      }

      const mainMenuButton = page.locator('#LeftColumn')
        .getByRole('button', { name: app.getText('AriaLabelOpenMenu') }).first();
      await mainMenuButton.focus();
      await page.keyboard.press('Enter');
      await pressUntilFocused('ArrowDown', page.locator(MENU_ITEM).first());
      await page.keyboard.press('Escape');
      await expect(mainMenuButton).toBeFocused();

      await app.chatListItem('Design Guild').first().locator('.ListItem-button').focus();
      await page.keyboard.press('Enter');
      await expect(app.composer()).toBeFocused();

      const chatMenuButton = page.locator('#MiddleColumn .HeaderActions button').last();
      await chatMenuButton.focus();
      await page.keyboard.press('Enter');
      await pressUntilFocused('ArrowDown', page.locator(`${MENU_ITEM}.destructive`));
      await page.keyboard.press('Enter');

      const dialog = page.getByRole('dialog');
      await expect(dialog).toHaveCount(1);
      const dialogButtons = dialog.getByRole('button');
      await pressUntilFocused('Tab', dialogButtons.last());
      await page.keyboard.press('Tab');
      await expect(dialogButtons.first()).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(chatMenuButton).toBeFocused();

      async function pressUntilFocused(key: string, target: Locator) {
        await expect(async () => {
          await page.keyboard.press(key);
          await expect(target).toBeFocused({ timeout: 100 });
        }).toPass();
      }
    });
  }
});
