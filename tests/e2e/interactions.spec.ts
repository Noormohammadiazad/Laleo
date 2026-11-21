// SPDX-License-Identifier: GPL-3.0-only

import { expect, runOnlyIn, test } from './support/app';

const SENT_TEXT = 'ارسال تست: the `optimistic` path works ✅';
const INCOMING_TEXT_FRAGMENT = 'رسیدم دفتر';
const HISTORY_SCROLL_STEPS = 12;
const HISTORY_SCROLL_DELTA = -1200;
const ANCHOR_TOLERANCE_PX = 2;

test.describe('interactions', () => {
  // Behavior, not pixels: these run on one desktop and one mobile layout
  runOnlyIn('desktop-light', 'mobile-light');

  test('optimistic send of mixed Persian and English', { tag: '@cap:messaging' }, async ({ app }) => {
    await app.openMain();
    await app.openChat('لیلا احمدی');
    const countBefore = await app.messages().count();

    await app.composer().click();
    await app.page.keyboard.insertText(SENT_TEXT);
    await app.submitComposer();

    const sent = app.messages().last();
    await expect(sent).toContainText('ارسال تست');
    await expect(sent.locator('.text-content')).toHaveAttribute('dir', 'auto');
    await expect(app.messages()).toHaveCount(countBefore + 1);
    // The fixture confirms the send, so the bubble ends up delivered rather than pending
    await expect(sent.locator('.MessageOutgoingStatus .icon-check, .MessageOutgoingStatus .icon-message-succeeded,'
      + ' .MessageOutgoingStatus .icon-message-read').first()).toBeVisible();
  });

  test('typing indicator and an incoming message', { tag: '@cap:typing' }, async ({ app }) => {
    await app.openMain();
    await app.openChat('لیلا احمدی');

    await app.runEvent('typing');
    await expect(app.page.locator('.MiddleHeader')).toContainText('typing');

    await app.runEvent('incomingMessage');
    await expect(app.messages().last()).toContainText(INCOMING_TEXT_FRAGMENT);
    await expect(app.page.locator('.MiddleHeader')).not.toContainText('typing');
  });

  test('scrolling back through a long history keeps the reading position', async ({ app }) => {
    await app.openMain();
    await app.openChat('Alex Morgan');
    const list = app.page.locator('#MiddleColumn .MessageList');
    const initialCount = await app.messages().count();

    for (let step = 0; step < HISTORY_SCROLL_STEPS; step++) {
      await list.hover();
      await app.page.mouse.wheel(0, HISTORY_SCROLL_DELTA);
      await app.page.waitForTimeout(120);
    }
    await expect.poll(() => app.messages().count()).toBeGreaterThan(initialCount);

    // While older messages are prepended, the message on screen must not move
    const anchor = app.messages().first();
    await anchor.scrollIntoViewIfNeeded();
    const anchorId = await anchor.getAttribute('data-message-id');
    const before = await app.page.locator(`.Message[data-message-id="${anchorId}"]`).boundingBox();
    await list.hover();
    await app.page.mouse.wheel(0, -1);
    await app.page.waitForTimeout(1500);
    const after = await app.page.locator(`.Message[data-message-id="${anchorId}"]`).boundingBox();
    expect(Math.abs((after?.y ?? 0) - (before?.y ?? 0))).toBeLessThanOrEqual(ANCHOR_TOLERANCE_PX + 1);
  });

  test('jumping to a replied message', async ({ app }) => {
    await app.openMain();
    await app.openChat('عمر حداد');
    const reply = app.messages().filter({ hasText: 'سأراجعه اليوم مساءً' });
    await reply.locator('.message-subheader, .EmbeddedMessage').first().click();
    await expect(app.messages().filter({ hasText: 'design-system-v1.3.pdf' })).toBeInViewport();
  });

  test('reports the backend methods the UI still calls without a fixture', async ({ app }, testInfo) => {
    await app.openMain();
    await app.openChat('Design Guild');
    await app.settle();
    const methods = await app.getUnimplementedMethods();
    await testInfo.attach('unimplemented-fixture-methods', { body: methods.join('\n'), contentType: 'text/plain' });
    expect(methods).not.toContain('fetchChats');
    expect(methods).not.toContain('fetchMessages');
  });
});
