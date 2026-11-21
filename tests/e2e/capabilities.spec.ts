// SPDX-License-Identifier: GPL-3.0-only

import type { AppDriver } from './support/app';

import {
  expect, ROW, runOnlyIn, test,
} from './support/app';
import { clickMenuItem, waitForMenu } from './support/menu';

// Capabilities the memory adapter turns on, shown working, and the same entry points gone when it leaves them out
// (gate G-CAP, `npm run check:capabilities`). Capabilities whose entry points are not yet tied to the manifest are
// listed as pending in `dev/checkCapabilities.ts`.
const ONLINE_CONTACT = 'لیلا احمدی';
const FOLDER_TABS_SELECTOR = '#LeftColumn .TabList';
const NO_EVENT_WAIT_MS = 1000;

test.describe('capabilities on', () => {
  runOnlyIn('desktop-light', 'mobile-dark');

  test('folders', { tag: '@cap:folders' }, async ({ app }) => {
    await app.openMain();
    await app.page.locator(FOLDER_TABS_SELECTOR).first().getByText(/^Work/).first().click();
    // Lists of other folders stay mounted behind the active one
    const activeList = app.page.locator('#LeftColumn .chat-list.Transition_slide-active');
    await expect(activeList.locator('.ListItem.Chat', { hasText: 'Design Guild' }).first()).toBeVisible();
    await expect(activeList.locator('.ListItem.Chat', { hasText: 'Alex Morgan' })).toHaveCount(0);
  });

  test('search in a chat', { tag: '@cap:search' }, async ({ app, isMobile }) => {
    await app.openMain();
    await app.openChat('Design Guild');
    await (await findSearchButton(app, isMobile)).click();
    const search = app.page.locator('#MiddleSearch');
    await search.locator('input').fill('AGENDA');
    await expect(search.getByText('Priya Raman')).toBeVisible();
    await expect(search.getByText('Mateo Silva')).toBeVisible();
  });

  test('media and links of a chat', { tag: '@cap:search' }, async ({ app }) => {
    await app.openMain();
    await app.openChat(ONLINE_CONTACT);
    await app.page.locator('.MiddleHeader .ChatInfo').click();
    const profile = app.page.locator('#RightColumn');
    await profile.getByText('Media', { exact: true }).first().click();
    await expect(profile.locator('.Media').first()).toBeVisible();
    await profile.getByText('Links', { exact: true }).first().click();
    await expect(profile.getByText('staging.example.com').first()).toBeVisible();
  });

  test('presence', { tag: '@cap:presence' }, async ({ app }) => {
    await app.openMain();
    await expect(app.chatListItem(ONLINE_CONTACT).locator('.avatar-online-shown')).toHaveCount(1);
  });

  test('contacts', { tag: '@cap:contacts' }, async ({ app }) => {
    await app.openMain();
    await app.openMainMenu();
    await clickMenuItem(app.page.getByRole('menuitem', { name: 'Contacts' }));
    const contacts = app.page.locator('#LeftColumn .contact-list-item');
    await expect(contacts.filter({ hasText: ONLINE_CONTACT })).toHaveCount(1);
    await app.settle();
    await app.snap('contacts');
  });

  test('sessions', { tag: '@cap:sessions' }, async ({ app }) => {
    await app.openMain();
    await app.openSettings();
    await app.page.locator(`#Settings ${ROW}`, { hasText: 'Active Sessions' }).click();
    await expect(app.page.locator('#Settings')).toContainText('Pixel 9');
    await app.snap('sessions');
  });
});

test.describe('capabilities on, interactions', () => {
  runOnlyIn('desktop-light');

  test('reactions', { tag: '@cap:reactions' }, async ({ app }) => {
    await app.openMain();
    await app.openChat('Design Guild');
    await expect(app.page.locator('#MiddleColumn .Reactions').first()).toBeVisible();
    await app.page.locator('#MiddleColumn .Message').last().locator('.message-content').click({ button: 'right' });
    await expect(app.page.locator('.MessageContextMenu .ReactionSelector')).toBeVisible();
  });
});

test.describe('capabilities off', () => {
  runOnlyIn('desktop-light');

  // The toggler stays in the header as an empty container; its entry point is the row of story avatars
  test('stories', { tag: '@cap-off:stories' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['stories'] });
    await app.settle();
    await expect(app.page.getByRole('button', { name: 'Open Story List' }).getByRole('img')).toHaveCount(0);
  });

  test('folders', { tag: '@cap-off:folders' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['folders'] });
    await expect(app.chatListItems().first()).toBeVisible();
    await expect(app.page.locator(FOLDER_TABS_SELECTOR)).toHaveCount(0);
  });

  test('tiers', { tag: '@cap-off:tiers' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['tiers'] });
    await app.openSettings();
    await expect(app.page.locator(`#Settings ${ROW}`, { hasText: 'Premium' })).toHaveCount(0);

    // With no plan to buy, nothing is locked behind one
    await app.page.locator(`#Settings ${ROW}`, { hasText: 'Privacy and Security' }).click();
    await app.page.locator(`#Settings ${ROW}`, { hasText: 'voice or video messages' }).click();
    await expect(app.page.locator('#Settings').getByText('Nobody', { exact: true }).first()).toBeVisible();
    await expect(app.page.locator('#Settings').getByText('Premium')).toHaveCount(0);
  });

  test('presence', { tag: '@cap-off:presence' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['presence'] });
    await expect(app.chatListItem(ONLINE_CONTACT).locator('.avatar-online-shown')).toHaveCount(0);
  });

  test('selfChat', { tag: '@cap-off:selfChat' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['selfChat'] });
    await expect(app.chatListItems().first()).toBeVisible();
    await expect(app.chatListItem('Saved Messages')).toHaveCount(0);
    await app.openMainMenu();
    await expect(app.page.getByRole('menuitem', { name: 'Contacts' })).toBeVisible();
    await expect(app.page.getByRole('menuitem', { name: 'Saved Messages' })).toHaveCount(0);
  });

  test('sessions', { tag: '@cap-off:sessions' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['sessions'] });
    await app.openSettings();
    await expect(app.page.locator(`#Settings ${ROW}`, { hasText: 'Language' }).first()).toBeVisible();
    await expect(app.page.locator(`#Settings ${ROW}`, { hasText: 'Active Sessions' })).toHaveCount(0);
  });

  test('groups and channels', { tag: ['@cap-off:groups', '@cap-off:channels'] }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['groups', 'channels'] });
    await app.page.locator('#LeftColumn .NewChatButton button').first().click({ force: true });
    await expect(app.page.getByRole('menuitem', { name: 'New Message' })).toBeVisible();
    await expect(app.page.getByRole('menuitem', { name: 'New Group' })).toHaveCount(0);
    await expect(app.page.getByRole('menuitem', { name: 'New Channel' })).toHaveCount(0);
  });

  test('contacts', { tag: '@cap-off:contacts' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['contacts'] });
    await app.openMainMenu();
    await expect(app.page.getByRole('menuitem', { name: 'Settings' })).toBeVisible();
    await expect(app.page.getByRole('menuitem', { name: 'Contacts' })).toHaveCount(0);
  });

  test('stickers and GIFs', { tag: ['@cap-off:stickers', '@cap-off:gifs'] }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['stickers', 'gifs'] });
    await app.openChat('Design Guild');
    await app.page.locator('#MiddleColumn').getByRole('button', { name: 'Choose emoji, sticker or GIF' }).hover();
    const footer = app.page.locator('.SymbolMenu .SymbolMenu-footer');
    await expect(footer.getByRole('button', { name: 'Emoji', exact: true })).toBeVisible();
    await expect(footer.getByRole('button', { name: 'Stickers', exact: true })).toHaveCount(0);
    await expect(footer.getByRole('button', { name: 'GIFs', exact: true })).toHaveCount(0);
  });

  test('reactions', { tag: '@cap-off:reactions' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['reactions'] });
    await app.openChat('Design Guild');
    const lastMessage = app.page.locator('#MiddleColumn .Message').last();
    await expect(lastMessage).toBeVisible();
    await expect(app.page.locator('#MiddleColumn .Reactions')).toHaveCount(0);
    await lastMessage.locator('.message-content').click({ button: 'right' });
    await expect(app.page.locator('.MessageContextMenu').getByRole('menuitem').first()).toBeVisible();
    await expect(app.page.locator('.MessageContextMenu .ReactionSelector')).toHaveCount(0);
  });

  test('calls', { tag: '@cap-off:calls' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['calls'] });
    await app.openChat(ONLINE_CONTACT);
    const header = app.page.locator('.MiddleHeader');
    await expect(header.getByText(ONLINE_CONTACT).first()).toBeVisible();
    await expect(header.getByRole('button', { name: 'Call' })).toHaveCount(0);
  });

  test('credits', { tag: '@cap-off:credits' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['credits'] });
    await app.openSettings();
    await expect(app.page.locator(`#Settings ${ROW}`, { hasText: 'Language' }).first()).toBeVisible();
    await expect(app.page.locator(`#Settings ${ROW}`, { hasText: 'My Stars' })).toHaveCount(0);
  });

  test('search', { tag: '@cap-off:search' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['search'] });
    await app.openChat('Design Guild');
    await expect(app.messages().first()).toBeVisible();
    await expect(await findSearchButton(app)).toHaveCount(0);

    await app.page.locator('.MiddleHeader .ChatInfo').click();
    const profile = app.page.locator('#RightColumn');
    await expect(profile.getByText('Members', { exact: true }).first()).toBeVisible();
    await expect(profile.getByText('Media', { exact: true })).toHaveCount(0);
  });

  test('typing', { tag: '@cap-off:typing' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['typing'] });
    await app.openChat(ONLINE_CONTACT);
    await app.runEvent('typing');
    await app.page.waitForTimeout(NO_EVENT_WAIT_MS);
    await expect(app.page.locator('.MiddleHeader')).not.toContainText('typing');
  });
});

// Phones have the button in the chat's menu
async function findSearchButton(app: AppDriver, isMobile?: boolean) {
  const header = app.page.locator('.MiddleHeader');
  if (!isMobile) return header.getByRole('button', { name: /^Search/ });

  await header.getByRole('button', { name: 'More options' }).click();
  await waitForMenu(app.page.getByRole('menuitem', { name: 'Mute' }));
  return app.page.getByRole('menuitem', { name: 'Search' });
}
