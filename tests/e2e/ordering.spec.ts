// SPDX-License-Identifier: GPL-3.0-only

import type { AppDriver } from './support/app';

import { expect, runOnlyIn, test } from './support/app';

// Backends whose message ids say nothing about their order. The late messages all belong between the same two
// messages, which uses up the numbers there, so the runtime renumbers the whole chat while it is on screen.
const CHAT = 'لیلا احمدی';
const LATE_MESSAGE_COUNT = 24;
const MAX_ANCHOR_SHIFT = 1;
const ANCHOR_ATTRIBUTE = 'data-e2e-anchor';
const HISTORY_SCROLL = 900;

function readLateTexts(app: AppDriver) {
  return app.messages().filter({ hasText: /Late message/ }).locator('.text-content')
    .evaluateAll((elements) => elements.map((element) => /Late message \d+(?=\.)/.exec(element.textContent)?.[0]));
}

function readIds(app: AppDriver) {
  return app.messages().evaluateAll((elements) => elements.map(({ id }) => id));
}

test.describe('message ordering', () => {
  runOnlyIn('desktop-light', 'mobile-dark');

  test('late messages take their place by time, below what is being read', async ({ app }) => {
    await app.openMain('', { ordering: 'timestamp' });
    await app.openChat(CHAT);
    const idsBefore = await readIds(app);

    await app.runEvent('lateMessages');

    // They sit in order, before the newest message, and the chat was renumbered on the way
    await expect.poll(() => readLateTexts(app)).toEqual(
      Array.from({ length: LATE_MESSAGE_COUNT }, (_, index) => `Late message ${index + 1}`),
    );
    await expect(app.messages().last()).toContainText('iPhone 15');
    const idsAfter = await readIds(app);
    expect(idsAfter.filter((id) => idsBefore.includes(id))).toEqual([]);

    // The list in the left column still shows the newest message, and sending works on the new numbers
    await expect(app.chatListItem(CHAT).first()).toContainText('iPhone 15');
    await app.composer().fill('After the late ones');
    await app.submitComposer();
    await expect(app.messages().last()).toContainText('After the late ones');
    await expect(app.messages().last()).toHaveAttribute('id', /^message-\d+$/);
  });

  test('a renumbered chat keeps its scroll position and its elements', async ({ app }) => {
    await app.openMain('', { ordering: 'timestamp' });
    await app.openChat(CHAT);

    const list = app.page.locator('#MiddleColumn .MessageList');
    await list.evaluate((element, distance) => element.scrollBy(0, -distance), HISTORY_SCROLL);
    await app.settle();

    // The message in the middle of the screen is marked, so a new element in its place would show
    const topBefore = await list.evaluate((element, attribute) => {
      const { top, height } = element.getBoundingClientRect();
      const anchor = [...element.querySelectorAll('.Message')].find((message) => (
        message.getBoundingClientRect().bottom > top + height / 2
      ))!;
      anchor.setAttribute(attribute, '');
      return anchor.getBoundingClientRect().top;
    }, ANCHOR_ATTRIBUTE);

    const anchor = app.page.locator(`[${ANCHOR_ATTRIBUTE}]`);
    const idBefore = await anchor.getAttribute('id');
    await app.runEvent('lateMessages');
    await expect(anchor).not.toHaveAttribute('id', idBefore!);
    await expect(anchor).toHaveCount(1);
    await app.settle();

    const topAfter = await anchor.evaluate((element) => element.getBoundingClientRect().top);
    expect(Math.abs(topAfter - topBefore)).toBeLessThanOrEqual(MAX_ANCHOR_SHIFT);
  });

  test('messages keep their numbers over a reload, as the cache expects', async ({ app }) => {
    await app.openMain('', { ordering: 'timestamp' });
    await app.openChat(CHAT);
    const ids = await readIds(app);

    // The address holds the chat, so it opens again by itself, over the chat list on a phone
    await app.page.reload();
    await expect(app.messages().first()).toBeVisible();
    await app.settle();
    expect(await readIds(app)).toEqual(ids);
  });

  test('a timeline backend shows its pages as they come', async ({ app }) => {
    await app.openMain('', { ordering: 'timeline' });
    await app.openChat(CHAT);
    await expect(app.messages().last()).toContainText('iPhone 15');

    await app.runEvent('incomingMessage');
    await expect(app.messages().last()).toContainText('staging');
    await expect(app.messages().filter({ has: app.page.locator('.EmbeddedMessage') }).first()).toBeVisible();
  });
});
