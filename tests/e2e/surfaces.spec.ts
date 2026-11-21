// SPDX-License-Identifier: GPL-3.0-only

import {
  expect, ROW, runOnlyIn, test,
} from './support/app';

function testInfoIsMobile() {
  return test.info().project.name.startsWith('mobile');
}

// Capability surfaces that every downstream backend may switch on: stories, calls, tiers and credits, pickers and
// the media viewer
test.describe('capability surfaces', () => {
  runOnlyIn('desktop-light', 'desktop-dark', 'mobile-light');

  test('stories', { tag: ['@cap:stories'] }, async ({ app }) => {
    await app.openMain();
    await app.page.getByRole('button', { name: 'Open Story List' }).click();
    // The ribbon expands first; a click during the expansion lands on the wrong person
    await app.settle();
    await app.page.getByRole('button', { name: /^لیلا احمدی/ }).first().click();
    await expect(app.page.locator('#StoryViewer')).toContainText('طلوع آفتاب');
    // The story plays on while the picture is taken, and finished animations would skip to the next one
    await app.page.keyboard.press('Space');
    await app.snap('story-viewer', {
      animations: 'allow', extraMasks: [app.page.locator('#StoryViewer span[aria-hidden]:has(> i)')],
    });
  });

  test('incoming call', { tag: ['@cap:calls'] }, async ({ app }) => {
    await app.openMain();
    await app.runEvent('incomingCall');
    const declineButton = app.page.getByRole('button', { name: 'Decline' });
    await expect(declineButton).toBeVisible();
    await expect(declineButton).toBeInViewport({ ratio: 1 });
    await app.snap('call-incoming');
    await declineButton.click();
    await expect(declineButton).toHaveCount(0);
  });

  // Accepting starts the call engine, whose signaling goes to the backend through `CallsPort.signal`
  test('accepted call', { tag: ['@cap:calls'] }, async ({ app }) => {
    const errors: string[] = [];
    app.page.on('pageerror', (err) => errors.push(err.message));
    await app.openMain();
    await app.runEvent('incomingCall');
    await app.page.getByRole('button', { name: 'Accept' }).click();
    await expect(app.page.getByRole('button', { name: 'Accept' })).toHaveCount(0);
    await expect(app.page.getByRole('button', { name: 'End Call' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('outgoing call', { tag: ['@cap:calls'] }, async ({ app }) => {
    // Known gap: on mobile the call action sits in the header menu, which this test does not drive yet
    test.skip(testInfoIsMobile(), 'Desktop layouts only');
    await app.openMain();
    await app.openChat('لیلا احمدی');
    await app.page.locator('.MiddleHeader').getByRole('button', { name: 'Call' }).click();
    await expect(app.page.getByText('Hang Up').or(app.page.getByText('End Call')).first()).toBeVisible();
    // The call is requested first, and rings once the backend has answered
    await expect(app.page.getByText(app.getText('CallStatusWaiting'), { exact: true })).toBeVisible();
    await app.snap('call-outgoing');
  });

  test('tiers', { tag: ['@cap:tiers'] }, async ({ app }) => {
    await app.openMain();
    await app.openSettings();
    await app.page.locator(`#Settings ${ROW}`, { hasText: 'Premium' }).click();
    const dialog = app.page.locator('dialog[open], .modal-dialog').first();
    await expect(dialog).toBeVisible();
    await app.snapElement(dialog, 'tiers-modal', { extraMasks: [dialog.locator('canvas')] });
  });

  test('credits', { tag: ['@cap:credits'] }, async ({ app }) => {
    await app.openMain();
    await app.openSettings();
    // On mobile the dialog's box covers the whole screen, so the settings list behind it is in the golden; rows that
    // fill in late would otherwise move the list while the click scrolls it
    await app.settle();
    await app.page.locator(`#Settings ${ROW}`, { hasText: 'My Stars' }).click();
    const dialog = app.page.locator('dialog[open]').first();
    await expect(dialog.getByText('1,250').first()).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close' }).first()).toBeVisible();
    // The header graphic (sparkles and a swaying star) is driven by script, so everything before the title is masked
    await app.snapElement(dialog, 'credits-modal', {
      extraMasks: [dialog.locator('h2').first().locator('xpath=preceding-sibling::*')],
    });
  });

  test('sticker picker', { tag: ['@cap:stickers', '@cap:gifs'] }, async ({ app }) => {
    await app.openMain();
    await app.openChat('Design Guild');
    // On desktop the menu opens on hover; touch layouts open it with a tap
    const symbolButton = app.page.locator('#MiddleColumn')
      .getByRole('button', { name: 'Choose emoji, sticker or GIF' });
    await (testInfoIsMobile() ? symbolButton.click() : symbolButton.hover());
    const symbolMenu = app.page.locator('.SymbolMenu');
    await expect(symbolMenu.locator('.SymbolMenu-footer')).toBeVisible();
    await symbolMenu.locator('.SymbolMenu-footer').getByRole('button', { name: 'Stickers', exact: true }).click();
    await expect(symbolMenu.locator('.StickerButton').first()).toBeVisible();
    // Known gap: the picker never holds two identical frames (a section keeps loading and the grid keeps
    // animating), so it is checked by behavior rather than by a golden
    await expect(symbolMenu.locator('.StickerButton')).not.toHaveCount(0);
  });

  test('media viewer', { tag: ['@cap:messaging'] }, async ({ app }) => {
    await app.openMain();
    await app.openChat('عمر حداد');
    await app.messages().filter({ hasText: 'لقطات من ورشة العمل' }).locator('.media-inner').first().click();
    await expect(app.page.locator('#MediaViewer')).toBeVisible();
    await app.snap('media-viewer');
  });
});
