// SPDX-License-Identifier: GPL-3.0-only

import type { AppDriver } from './support/app';

import { BRAND } from '../../packages/engine/brand/brand.config';
import {
  expect, ROW, runOnlyIn, test,
} from './support/app';

const DOMAIN_CONTACT = 'Alex Morgan';
const DOMAIN_CHANNEL_LINK = `${BRAND.linkScheme}://resolve?domain=laleo.test`;
const COLLECTOR = 'Hana Sato';
const MODAL_SELECTOR = '.Modal.open';

async function openContact(app: AppDriver, title: string) {
  await app.page.locator('#app-search-input').click();
  await expect(app.page.locator('.LeftSearch')).toBeVisible();
  await app.page.locator('#app-search-input').fill(title);
  await app.page.locator('.LeftSearch .search-result', { hasText: title }).click();
}

async function openProfile(app: AppDriver) {
  await app.page.locator('#MiddleColumn .MiddleHeader .ChatInfo').click();
  await expect(app.page.locator('#RightColumn .ChatExtra')).toBeVisible();
}

test.describe('handles', () => {
  runOnlyIn('desktop-light');

  test('a domain handle shows which domain vouches for it', async ({ app }) => {
    await app.openMain();
    await app.openChat(DOMAIN_CONTACT);
    await openProfile(app);
    const handle = app.page.locator(`#RightColumn ${ROW}`, { hasText: 'alex@laleo.test' });
    await expect(handle).toContainText('laleo.test');
    await expect(handle.getByLabel('Verified')).toBeVisible();
  });

  test('a link to a domain handle opens its chat', async ({ app }) => {
    await app.openMain(`#?tgaddr=${encodeURIComponent(DOMAIN_CHANNEL_LINK)}`);
    await expect(app.page.locator('#MiddleColumn .MiddleHeader')).toContainText('Laleo Updates');
  });

  test('a collectible handle and phone number tell how they were bought', async ({ app }) => {
    await app.openMain();
    await openContact(app, COLLECTOR);
    await openProfile(app);
    const modal = app.page.locator(MODAL_SELECTOR);

    await app.page.locator(`#RightColumn ${ROW}`, { hasText: 'hana_s' }).click();
    await expect(modal).toContainText('@hana_s is a collectible username');
    await expect(modal).toContainText('2.5 TCN ($12.50)');
    await modal.getByRole('button', { name: 'Close' }).click();
    await expect(modal).toHaveCount(0);

    await app.page.locator(`#RightColumn ${ROW}`, { hasText: '+1 555' }).click();
    await expect(modal).toContainText('is a collectible phone number');
  });
});
