// SPDX-License-Identifier: GPL-3.0-only

import { test } from './support/app';

// Each conversation covers a different mix: Persian and Arabic with mixed BiDi, a large group with replies,
// reactions, a GIF and an album, a small Persian group, a channel with views, the 5,000-message history and the self
// chat. Tags name the capabilities each state shows (`npm run check:capabilities`).
const CHAT_STATES: [name: string, title: string, tags: string[]][] = [
  ['chat-persian', 'لیلا احمدی', ['@cap:messaging', '@cap:stickers', '@cap:tiers']],
  ['chat-arabic', 'عمر حداد', ['@cap:messaging']],
  ['chat-guild', 'Design Guild', ['@cap:channels', '@cap:reactions', '@cap:gifs']],
  ['chat-group', 'تیم محصول', ['@cap:groups']],
  ['chat-channel', 'Laleo Updates', ['@cap:channels']],
  ['chat-long', 'Alex Morgan', ['@cap:messaging']],
  ['chat-saved', 'Saved Messages', ['@cap:selfChat']],
];

test.describe('main screens', () => {
  test('chat list', { tag: ['@cap:folders', '@cap:presence', '@cap:stories'] }, async ({ app }) => {
    await app.openMain();
    await app.snap('chat-list');
  });

  for (const [name, title, tags] of CHAT_STATES) {
    test(name, { tag: tags }, async ({ app }) => {
      await app.openMain();
      await app.openChat(title);
      await app.snap(name);
    });
  }

  test('settings', { tag: ['@cap:tiers', '@cap:credits', '@cap:sessions'] }, async ({ app }) => {
    await app.openMain();
    await app.openSettings();
    await app.snap('settings');
  });
});
