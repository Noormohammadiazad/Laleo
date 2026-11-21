// SPDX-License-Identifier: GPL-3.0-only

import type { AppDriver } from './support/app';

import {
  expect, ROW, runOnlyIn, test,
} from './support/app';
import { clickMenuItem } from './support/menu';

const RTL_LANGUAGES = [
  { langCode: 'fa', name: 'Persian', chat: 'chat-persian', chatTitle: 'لیلا احمدی' },
  { langCode: 'ar', name: 'Arabic', chat: 'chat-arabic', chatTitle: 'عمر حداد' },
] as const;

test.describe('right-to-left interface', () => {
  // One light and one dark layout keep the right-to-left goldens focused
  runOnlyIn('desktop-light', 'mobile-dark');

  for (const {
    langCode, name, chat, chatTitle,
  } of RTL_LANGUAGES) {
    test(`${name}: chats`, async ({ app }) => {
      await app.openMain();
      await app.setLanguage(langCode);
      await app.closeSettings();
      await app.snap(`${langCode}-chat-list`);

      await app.openChat(chatTitle);
      // Every bubble picks its own direction, so right-to-left text with inline Latin reads correctly
      await expect(app.messages().locator('.text-content').first()).toHaveAttribute('dir', 'auto');
      await expect(app.composer()).toHaveAttribute('dir', 'auto');
      await app.snap(`${langCode}-${chat}`);

      await openProfile(app);
      await app.snap(`${langCode}-profile`);
    });

    test(`${name}: group and message menu`, async ({ app }) => {
      await app.openMain();
      await app.setLanguage(langCode);
      await app.closeSettings();
      await app.openChat('Design Guild');
      await app.snap(`${langCode}-chat-guild`);

      await app.openMessageMenu(app.messages().last());
      await app.snap(`${langCode}-message-menu`);
    });

    test(`${name}: menu and settings`, async ({ app }) => {
      await app.openMain();
      await app.setLanguage(langCode);
      await app.snap(`${langCode}-settings-language`);
      await app.closeSettings();

      await app.openMainMenu();
      // The picture of the account loads when the menu opens
      await expect(app.page.getByRole('menuitem', { name: 'Nika Farahani' }).locator('img')).toBeVisible();
      await app.snap(`${langCode}-main-menu`);
      await clickMenuItem(app.page.getByRole('menuitem', { name: app.getText('MenuSettings') }));
      await app.snap(`${langCode}-settings`);

      await app.page.locator(`#Settings ${ROW}`, { hasText: app.getText('SessionsTitle') }).click();
      await expect(app.page.locator('#Settings')).toContainText('Pixel 9');
      await app.snap(`${langCode}-sessions`);
    });

    test(`${name}: wallet`, async ({ app }) => {
      await app.openMain();
      await app.setLanguage(langCode);
      await app.closeSettings();
      await app.openMainMenu();
      await clickMenuItem(app.page.getByRole('menuitem', { name: app.getText('WalletMenuItem') }));
      const wallet = app.page.locator('dialog[open]').first();
      await expect(wallet.getByRole('button', { name: app.getText('WalletSend'), exact: true }).first()).toBeVisible();
      await app.snap(`${langCode}-wallet`);

      await wallet.getByRole('button', { name: app.getText('WalletSettingsTitle') }).click();
      await expect(wallet.getByText(app.getText('WalletWhatIsWallet'))).toBeVisible();
      await app.snap(`${langCode}-wallet-settings`);
    });
  }

  test('Persian content inside an English interface', async ({ app }) => {
    await app.openMain();
    await app.openChat('Design Guild');
    const persianMessage = app.messages().filter({ hasText: 'من بخش RTL رو برمی‌دارم' });
    await expect(persianMessage.locator('.text-content').first()).toHaveAttribute('dir', 'auto');
    await expect(persianMessage.first()).toBeVisible();
  });
});

async function openProfile(app: AppDriver) {
  await app.page.locator('#MiddleColumn .MiddleHeader .ChatInfo').click();
  await expect(app.page.locator('#RightColumn .Profile')).toBeVisible();
}
