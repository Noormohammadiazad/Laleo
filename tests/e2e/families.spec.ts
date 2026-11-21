// SPDX-License-Identifier: GPL-3.0-only

import { MEMORY_AUTH_CODE } from '@laleo/adapter-memory';
import type { Locator } from '@playwright/test';

import type { AppDriver } from './support/app';

import { BRAND } from '../../packages/engine/brand/brand.config';
import {
  expect, ROW, runOnlyIn, test,
} from './support/app';
import { clickMenuItem } from './support/menu';

// The capability families and their parts, one row each: with the capability its entry point is on screen and works,
// and without it the same place opens without the entry point (gate G-CAP, `npm run check:capabilities`).
type Surface = {
  capability: string;
  // Paid plans, when the demo backend's plans would lock the entry point
  without?: string;
  // The page's hash, which opens a chat
  hash?: string;
  // Runs before the page loads
  prepare?: (app: AppDriver) => Promise<unknown>;
  open?: (app: AppDriver) => Promise<void>;
  // Shows with and without the capability, so that a missing entry point does not pass for a place that failed to open
  anchor: (app: AppDriver) => Locator;
  entry: (app: AppDriver) => Locator;
  // Something on the screen keeps waiting, such as the media of a demo call
  isNeverIdle?: true;
  use?: (app: AppDriver) => Promise<void>;
};

// The app starts the detector some seconds after it loads
const DETECTOR_TIMEOUT = 10000;

// Demo chats of the memory adapter, see `packages/adapter-memory/src/world/showcase.ts`
const NOTES = '#-1000000000104';
const TALK = '#-1000000000105';
const FIELD_NOTES = '#-1000000000106';
const LEILA = '#201';
const TOOLBOX = '#302';
const BAKERY = `#?tgaddr=${encodeURIComponent(`${BRAND.linkScheme}://resolve?domain=roya_bakery`)}`;
const FIELD_CHANNEL = `#?tgaddr=${encodeURIComponent(`${BRAND.linkScheme}://resolve?domain=field_notes`)}`;
const STORY_PICTURE = 'packages/engine/public/icon-512x512.png';
const APP_ORIGIN = 'https://toolbox.laleo.example/**';
const OWN_MESSAGE = 'Good point, I will shorten it';
const OTHER_MESSAGE = 'Shall we meet in person';
const LONG_TEXT = 'We will meet at the library on Thursday, and everybody brings a sketch of the new composer. We can '
  + 'also talk about the media viewer, the captions, and the plan for the next month, and then have lunch together '
  + 'somewhere close to the river.';
const PASSWORD = 'a quiet kettle';
const ARTICLE_LINK = 'https://journal.laleo.example/calm-interfaces';

const SURFACES: Surface[] = [
  {
    capability: 'messaging.edits',
    hash: TALK,
    open: (app) => openMessageMenu(app, OWN_MESSAGE),
    anchor: (app) => menuItem(app, 'Reply'),
    entry: (app) => menuItem(app, 'Edit'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Edit'));
      await expect(app.composer()).toContainText(OWN_MESSAGE);
      await app.settle();
      await app.composer().fill('Good point, 150 ms it is.');
      await app.page.keyboard.press('Enter');
      await expect(message(app, 'Good point, 150 ms it is.')).toContainText('edited');
    },
  },
  {
    capability: 'messaging.deletion',
    hash: TALK,
    open: (app) => openMessageMenu(app, OWN_MESSAGE),
    anchor: (app) => menuItem(app, 'Reply'),
    entry: (app) => menuItem(app, 'Delete'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Delete'));
      await app.page.locator('.Modal').getByRole('button', { name: /^Delete/ }).first().click();
      await expect(message(app, OWN_MESSAGE)).toHaveCount(0);
    },
  },
  {
    capability: 'messaging.forwards',
    hash: TALK,
    open: (app) => openMessageMenu(app, OTHER_MESSAGE),
    anchor: (app) => menuItem(app, 'Reply'),
    entry: (app) => menuItem(app, 'Forward'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Forward'));
      await app.page.locator('.Modal').getByText('Alex Morgan').first().click();
      await app.page.locator('.Modal .picker-footer-button').click();
      await app.page.getByRole('button', { name: /^Send Message/ }).click();
      await expect(app.chatListItem('Alex Morgan')).toContainText(OTHER_MESSAGE);
    },
  },
  {
    capability: 'messaging.pins',
    hash: TALK,
    open: (app) => openMessageMenu(app, OTHER_MESSAGE),
    anchor: (app) => menuItem(app, 'Reply'),
    entry: (app) => menuItem(app, 'Pin'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Pin'));
      await app.page.locator('.Modal').getByRole('button', { name: /^Pin/ }).last().click();
      await expect(app.page.locator('#MiddleColumn .HeaderPinnedMessageWrapper, #MiddleColumn [class*="Pinned"]')
        .filter({ hasText: OTHER_MESSAGE }).first()).toBeVisible();
    },
  },
  {
    capability: 'messaging.links',
    hash: TALK,
    open: (app) => openMessageMenu(app, OTHER_MESSAGE),
    anchor: (app) => menuItem(app, 'Reply'),
    entry: (app) => menuItem(app, 'Copy Message Link'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Copy Message Link'));
      await expect(app.page.locator('.Notification')).toBeVisible();
    },
  },
  {
    capability: 'messaging.drafts',
    hash: NOTES,
    anchor: (app) => app.composer(),
    entry: (app) => app.composer().getByText('Next up: how captions fold'),
  },
  {
    capability: 'messaging.scheduled',
    hash: TALK,
    open: async (app) => {
      await app.composer().fill('See you tomorrow');
      await app.page.locator('#MiddleColumn').getByRole('button', { name: /^Send Message/ }).click({ button: 'right' });
    },
    anchor: (app) => menuItem(app, 'Send Without Sound'),
    entry: (app) => menuItem(app, 'Schedule Message'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Schedule Message'));
      await app.page.locator('.CalendarModal').getByRole('button', { name: /^Send/ }).click();
      await app.page.locator('#MiddleColumn').getByRole('button', { name: 'Open scheduled messages' }).click();
      await expect(message(app, 'See you tomorrow')).toBeVisible();
    },
  },
  {
    capability: 'messaging.readReceipts',
    hash: LEILA,
    open: (app) => openMessageMenu(app, 'باشه، ممنون'),
    anchor: (app) => menuItem(app, 'Reply'),
    entry: (app) => app.page.locator('.MessageContextMenu').getByText(/^read /i),
  },
  {
    capability: 'messaging.linkPreviews',
    hash: TALK,
    open: async (app) => {
      await app.composer().fill(`Look: ${ARTICLE_LINK} `);
    },
    anchor: (app) => app.composer().getByText('Look:'),
    entry: (app) => app.page.locator('#MiddleColumn .Composer').getByText('Laleo Journal'),
  },
  {
    capability: 'management',
    hash: TALK,
    open: openProfile,
    anchor: (app) => profile(app).getByText('Hana Sato'),
    entry: (app) => app.page.locator('#RightColumn').getByRole('button', { name: 'Edit' }),
    use: async (app) => {
      await app.page.locator('#RightColumn').getByRole('button', { name: 'Edit' }).click();
      await profile(app).getByLabel('Group name').fill('Studio Table');
      await profile(app).getByRole('button', { name: 'Save' }).click();
      await expect(app.page.locator('.MiddleHeader')).toContainText('Studio Table');
    },
  },
  {
    capability: 'management.invites',
    hash: TALK,
    open: openManagement,
    anchor: (app) => profile(app).getByText('Administrators'),
    entry: (app) => profile(app).getByText('Invite Links', { exact: true }),
    use: async (app) => {
      await profile(app).getByText('Invite Links', { exact: true }).click();
      await expect(profile(app).getByText('Workshop guests')).toBeVisible();
    },
  },
  {
    capability: 'comments',
    hash: NOTES,
    open: (app) => scrollToMessage(app, 'New sketch'),
    anchor: (app) => message(app, 'New sketch'),
    entry: (app) => message(app, 'New sketch').getByText('3 comments'),
    use: async (app) => {
      await message(app, 'New sketch').getByText('3 comments').click();
      await expect(message(app, 'The send button could stay in place')).toBeVisible();
      await expect(message(app, OTHER_MESSAGE)).toHaveCount(0);
    },
  },
  {
    capability: 'comments.linking',
    hash: NOTES,
    open: openManagement,
    anchor: (app) => profile(app).getByText('Administrators'),
    entry: (app) => profile(app).getByText('Discussion', { exact: true }),
    use: async (app) => {
      await profile(app).getByText('Discussion', { exact: true }).click();
      await expect(profile(app).getByText('Studio Talk').first()).toBeVisible();
    },
  },
  {
    capability: 'topics',
    hash: FIELD_NOTES,
    anchor: (app) => message(app, 'Walk on Sunday'),
    // The chat opens at its end, and pills above the screen are collapsed
    entry: (app) => app.page.locator('#MiddleColumn .topic-pill', { hasText: 'Birds' }).last(),
    use: async (app) => {
      await app.page.locator('#MiddleColumn .topic-pill', { hasText: 'Birds' }).last().click();
      await expect(message(app, 'A kingfisher by the canal')).toBeVisible();
      await expect(message(app, 'Walk on Sunday').filter({ visible: true })).toHaveCount(0);
    },
  },
  {
    capability: 'polls',
    hash: TALK,
    open: openAttachMenu,
    anchor: (app) => menuItem(app, 'File'),
    entry: (app) => menuItem(app, 'Poll'),
    use: async (app) => {
      await closeAttachMenu(app);
      await scrollToMessage(app, 'Which script joins its letters?');
      await message(app, 'Which script joins its letters?').getByText('Latin').click();
      await expect(message(app, 'Which script joins its letters?')).toContainText('60%');
    },
  },
  {
    capability: 'todos',
    without: 'tiers',
    hash: TALK,
    open: openAttachMenu,
    anchor: (app) => menuItem(app, 'File'),
    entry: (app) => menuItem(app, 'Checklist'),
    use: async (app) => {
      await closeAttachMenu(app);
      await scrollToMessage(app, 'Before the workshop');
      await message(app, 'Before the workshop').getByText('Bring the projector').click();
      await expect(message(app, 'Before the workshop')).toContainText('2 of 3 completed');
    },
  },
  {
    capability: 'articles',
    hash: NOTES,
    anchor: (app) => message(app, 'Worth a read'),
    entry: (app) => message(app, 'Worth a read').getByText('Instant View'),
    use: async (app) => {
      await message(app, 'Worth a read').getByText('Instant View').click();
      await expect(app.page.getByText('What an app can leave out', { exact: true })).toBeVisible();
      await expect(app.page.getByText('One accent color')).toBeVisible();
    },
  },
  {
    capability: 'statistics',
    hash: NOTES,
    open: openHeaderMenu,
    anchor: (app) => menuItem(app, 'Edit'),
    entry: (app) => menuItem(app, 'Statistics'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Statistics'));
      await expect(profile(app).getByText('Followers').first()).toBeVisible();
    },
  },
  {
    capability: 'groupCalls',
    hash: TALK,
    anchor: (app) => app.page.locator('.MiddleHeader').getByText('Studio Talk'),
    entry: (app) => app.page.locator('#MiddleColumn .GroupCallTopPane').getByText('3 participants'),
    use: async (app) => {
      await app.page.locator('#MiddleColumn .GroupCallTopPane').click();
      await expect(app.page.getByText('Hana Sato').last()).toBeVisible();
      await expect(app.page.locator('.MiddleHeader .GroupCallTopPane')).toHaveCount(0);
    },
  },
  {
    capability: 'groupCalls.isVideoSupported',
    hash: TALK,
    open: async (app) => {
      await app.page.locator('#MiddleColumn .GroupCallTopPane').getByRole('button', { name: 'Join' }).click();
    },
    anchor: (app) => app.page.getByRole('button', { name: 'Leave' }),
    entry: (app) => app.page.getByRole('button', { name: 'Start Video' }),
    isNeverIdle: true,
  },
  {
    capability: 'bots',
    hash: TOOLBOX,
    open: (app) => scrollToMessage(app, 'Pick a button'),
    anchor: (app) => message(app, 'Pick a button'),
    entry: (app) => app.page.locator('#MiddleColumn').getByRole('button', { name: 'Count: 0' }),
    use: async (app) => {
      await app.page.locator('#MiddleColumn').getByRole('button', { name: 'Count: 0' }).click();
      await expect(app.page.locator('#MiddleColumn').getByRole('button', { name: 'Count: 1' })).toBeVisible();
      await app.page.locator('#MiddleColumn').getByRole('button', { name: 'Green tea' }).click();
      await expect(message(app, 'Green tea')).toBeVisible();
    },
  },
  {
    capability: 'bots.inline',
    hash: TALK,
    open: async (app) => {
      await app.composer().pressSequentially('@toolbox_bot sen');
    },
    anchor: (app) => app.composer().getByText('@toolbox_bot sen'),
    entry: (app) => app.page.locator('#MiddleColumn').getByText('70 °C, two minutes'),
    use: async (app) => {
      await app.page.locator('#MiddleColumn').getByText('70 °C, two minutes').click();
      await expect(message(app, 'Sencha').getByText('@toolbox_bot')).toBeVisible();
    },
  },
  {
    capability: 'bots.signIn',
    hash: TOOLBOX,
    open: (app) => scrollToMessage(app, 'Pick a button'),
    anchor: (app) => app.page.locator('#MiddleColumn').getByRole('button', { name: 'Count: 0' }),
    entry: (app) => app.page.locator('#MiddleColumn').getByRole('button', { name: 'Read the journal' }),
    use: async (app) => {
      await app.page.locator('#MiddleColumn').getByRole('button', { name: 'Read the journal' }).click();
      await expect(app.page.locator('.Modal')).toContainText('journal.laleo.example');
    },
  },
  {
    capability: 'miniApps',
    hash: TOOLBOX,
    open: (app) => scrollToMessage(app, 'Pick a button'),
    anchor: (app) => app.page.locator('#MiddleColumn').getByRole('button', { name: 'Count: 0' }),
    entry: (app) => app.page.locator('#MiddleColumn').getByRole('button', { name: 'Open the app' }),
    use: async (app) => {
      await app.page.route(APP_ORIGIN, (route) => route.fulfill({
        contentType: 'text/html', body: '<!doctype html><h1>Tea timer</h1>',
      }));
      await app.page.locator('#MiddleColumn').getByRole('button', { name: 'Open the app' }).click();
      await app.page.locator('.Modal').getByRole('button', { name: 'Confirm' }).click();
      await expect(app.page.frameLocator('iframe[src^="https://toolbox."]').getByText('Tea timer')).toBeVisible();
    },
  },
  {
    capability: 'miniApps.attachments',
    hash: TALK,
    open: openAttachMenu,
    anchor: (app) => menuItem(app, 'File'),
    entry: (app) => menuItem(app, 'Tea timer'),
  },
  {
    capability: 'widgets',
    hash: TOOLBOX,
    anchor: (app) => message(app, 'A message can also come through another bot'),
    entry: (app) => app.page.locator('#MiddleColumn .Message .widget-frame'),
  },
  {
    capability: 'transcription',
    without: 'tiers',
    hash: TOOLBOX,
    anchor: (app) => message(app, 'A message can also come through another bot'),
    entry: (app) => app.page.locator('#MiddleColumn .Audio').getByRole('button', { name: 'Transcript' }),
    use: async (app) => {
      await app.page.locator('#MiddleColumn .Audio').getByRole('button', { name: 'Transcript' }).click();
      await expect(app.page.locator('#MiddleColumn .Message').getByText('The kettle is on.')).toBeVisible();
    },
  },
  {
    capability: 'summaries',
    hash: NOTES,
    open: (app) => scrollToMessage(app, 'We tried three layouts'),
    anchor: (app) => message(app, 'We tried three layouts'),
    entry: (app) => message(app, 'We tried three layouts').getByRole('button', { name: 'Show AI Summary' }),
    use: async (app) => {
      await message(app, 'We tried three layouts').getByRole('button', { name: 'Show AI Summary' }).click();
      await expect(app.page.locator('#MiddleColumn').getByText('AI Summary', { exact: true })).toBeVisible();
    },
  },
  {
    capability: 'assistant',
    hash: TALK,
    open: async (app) => {
      await app.composer().fill(LONG_TEXT);
    },
    anchor: (app) => app.composer().getByText('We will meet at the library'),
    entry: (app) => app.page.locator('#MiddleColumn').getByRole('button', { name: 'AI Editor' }),
    use: async (app) => {
      await app.page.locator('#MiddleColumn').getByRole('button', { name: 'AI Editor' }).first().click();
      await app.page.locator('.Modal').getByText('Formal', { exact: true }).first().click();
      await expect(app.page.locator('.Modal').getByText('Result')).toBeVisible();
    },
  },
  {
    capability: 'assistant.tones',
    hash: TALK,
    open: async (app) => {
      await app.composer().fill(LONG_TEXT);
      await app.page.locator('#MiddleColumn').getByRole('button', { name: 'AI Editor' }).first().click();
    },
    anchor: (app) => app.page.locator('.Modal').getByText('Original'),
    entry: (app) => app.page.locator('.Modal').getByText('New Style'),
  },
  {
    capability: 'assistant.chatStyles',
    hash: TALK,
    open: async (app) => {
      await app.composer().fill(LONG_TEXT);
      await app.page.locator('#MiddleColumn').getByRole('button', { name: 'AI Editor' }).first().click();
      await app.page.locator('.Modal').getByText('Formal', { exact: true }).first().click();
    },
    anchor: (app) => app.page.locator('.Modal').getByText('Result'),
    entry: (app) => app.page.locator('.Modal').getByText('Always use in this chat'),
    use: async (app) => {
      await app.settle();
      await app.page.locator('.Modal').getByText('Always use in this chat').click();
      await app.page.locator('.Modal').getByRole('button', { name: 'Apply', exact: true }).click();
      await expect(app.page.locator('.Modal')).toHaveCount(0);
      await expect(app.composer()).toContainText('Dear all');
      await app.composer().fill('We meet on Thursday');
      await app.page.locator('#MiddleColumn').getByRole('button', { name: 'AI Editor: Formal' }).click();
      await expect(message(app, 'Dear all, We meet on Thursday')).toBeVisible();
    },
  },
  {
    capability: 'business',
    hash: BAKERY,
    open: openProfile,
    anchor: (app) => profile(app).getByText('@roya_bakery'),
    entry: (app) => profile(app).getByText('Business hours'),
  },
  {
    capability: 'feed',
    anchor: (app) => app.page.getByRole('button', { name: 'Open menu' }),
    entry: (app) => app.page.locator('#LeftColumn').getByRole('button', { name: 'News', exact: true }),
    use: async (app) => {
      await openFeed(app);
      await feed(app).getByRole('tab', { name: 'Added' }).click();
      await expect(feed(app).getByText('Can we move the call to 4?').first()).toBeVisible();
      await feed(app).locator('.Transition_slide-active').getByText('Tip of the day').click();
      await expect(app.page.locator('.MiddleHeader')).toContainText('Laleo Updates');
    },
  },
  {
    capability: 'feed.recommended',
    open: openFeed,
    anchor: (app) => feed(app).getByRole('tab', { name: 'Added' }),
    entry: (app) => feed(app).getByRole('tab', { name: 'For you' }),
    use: async (app) => {
      const pick = feed(app).getByText('Tide pools');
      await pick.click({ button: 'right' });
      await clickMenuItem(menuItem(app, 'Hide Channel'));
      await expect(pick).toHaveCount(0);
    },
  },
  {
    capability: 'feed.interests',
    open: openFeed,
    anchor: (app) => feed(app).getByText('Tide pools'),
    entry: (app) => feed(app).getByText('What are you interested in?'),
    use: async (app) => {
      await feed(app).getByRole('checkbox', { name: 'Nature' }).click();
      await feed(app).getByRole('button', { name: 'Save Interests' }).click();
      await expect(app.page.getByText('Interests saved')).toBeVisible();
      await expect(feed(app).getByText('What are you interested in?')).toHaveCount(0);
    },
  },
  {
    capability: 'feed.feedOnly',
    hash: FIELD_CHANNEL,
    anchor: (app) => app.page.locator('.MiddleHeader').getByText('Field Notes'),
    entry: (app) => app.page.locator('#MiddleColumn').getByRole('button', { name: 'Add to News' }),
    use: async (app) => {
      await app.page.locator('#MiddleColumn').getByRole('button', { name: 'Add to News' }).click();
      await expect(app.page.locator('#MiddleColumn').getByText(/Add to Chats|Added to News/).first()).toBeVisible();
      await expect(app.chatListItem('Field Notes')).toHaveCount(0);
    },
  },
  {
    capability: 'stories.posting',
    open: openStoryRibbon,
    anchor: (app) => app.page.getByText('My Story'),
    entry: (app) => addStoryButton(app),
    use: async (app) => {
      await openStoryEditor(app);
      await app.page.locator('#editable-story-caption-text').fill('Fresh from the oven');
      await openStoryPublisher(app);
      await publisher(app).getByRole('button', { name: 'Post Story' }).click();
      await expect(app.page.locator('#editable-story-caption-text')).toHaveCount(0);
      await app.page.locator('#StoryRibbon').getByText('My Story').click();
      await expect(app.page.locator('#StoryViewer')).toContainText('Fresh from the oven');
    },
  },
  {
    capability: 'stories.kept',
    open: async (app) => {
      await openStoryRibbon(app);
      await app.page.locator('#StoryRibbon').getByText('My Story').click({ button: 'right' });
    },
    anchor: (app) => menuItem(app, 'Post Story'),
    entry: (app) => menuItem(app, 'Posted Stories'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Posted Stories'));
      await expect(profile(app).locator('.scroll-item').first()).toBeVisible();
    },
  },
  {
    capability: 'stories.weather',
    open: async (app) => {
      await openStoryRibbon(app);
      await openStoryEditor(app);
      await app.page.getByRole('img', { name: 'Stickers' }).click();
    },
    anchor: (app) => app.page.getByRole('button', { name: 'Link', exact: true }),
    entry: (app) => app.page.getByRole('button', { name: 'Weather', exact: true }),
    use: async (app) => {
      await app.page.context().grantPermissions(['geolocation']);
      await app.page.context().setGeolocation({ latitude: 52, longitude: 4.9 });
      const button = app.page.getByRole('button', { name: 'Weather', exact: true });
      await button.click();
      await expect(button).toHaveCount(0);
    },
  },
  {
    capability: 'contacts.closeFriends',
    open: async (app) => {
      await openStoryRibbon(app);
      await openStoryEditor(app);
      await openStoryPublisher(app);
    },
    anchor: (app) => publisher(app).getByText('Selected Users', { exact: true }),
    entry: (app) => publisher(app).getByText('Close Friends', { exact: true }),
    use: async (app) => {
      await publisher(app).getByRole('button', { name: 'Edit' }).nth(2).click();
      await publisher(app).getByText('Alex Morgan').click();
      await publisher(app).getByRole('button', { name: 'Save' }).click();
      await expect(publisher(app).getByRole('button', { name: 'Edit' }).nth(2)).toHaveText('Alex');
    },
  },
  {
    capability: 'chatList.pins',
    open: openChatMenu,
    anchor: (app) => menuItem(app, 'Quick Preview'),
    entry: (app) => menuItem(app, 'Pin to Top'),
  },
  {
    capability: 'chatList.archive',
    open: openChatMenu,
    anchor: (app) => menuItem(app, 'Quick Preview'),
    entry: (app) => menuItem(app, 'Archive'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Archive'));
      await expect(app.chatListItem('Alex Morgan')).toHaveCount(0);
    },
  },
  {
    capability: 'chatList.mutes',
    open: openChatMenu,
    anchor: (app) => menuItem(app, 'Quick Preview'),
    entry: (app) => menuItem(app, 'Mute...'),
  },
  {
    capability: 'chatList.unreadMarks',
    open: openReadChatMenu,
    anchor: (app) => menuItem(app, 'Quick Preview'),
    entry: (app) => menuItem(app, 'Mark as Unread'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Mark as Unread'));
      // A menu that is still closing takes the next click
      await expect(app.page.getByRole('menuitem')).toHaveCount(0);
      await openReadChatMenu(app);
      await expect(menuItem(app, 'Mark as Read')).toBeVisible();
    },
  },
  {
    capability: 'reporting',
    hash: TALK,
    open: (app) => openMessageMenu(app, OTHER_MESSAGE),
    anchor: (app) => menuItem(app, 'Reply'),
    entry: (app) => menuItem(app, 'Report'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Report'));
      await app.page.locator('.Modal').getByText('Spam').first().click();
      await expect(app.page.locator('.Notification')).toBeVisible();
    },
  },
  {
    capability: 'search.global',
    open: async (app) => {
      await app.page.locator('#app-search-input').click();
      await expect(app.page.locator('.LeftSearch')).toBeVisible();
      await app.page.locator('#app-search-input').pressSequentially('reading club');
    },
    anchor: (app) => app.page.locator('.LeftSearch'),
    entry: (app) => app.page.locator('.LeftSearch').getByText('Reading Club'),
  },
  {
    capability: 'translation',
    open: (app) => openSettingsScreen(app, 'Language'),
    anchor: (app) => settings(app).getByText('فارسی').first(),
    entry: (app) => settings(app).getByText('Show Translate Button'),
  },
  {
    capability: 'translation.chatSwitch',
    without: 'tiers',
    hash: TALK,
    prepare: stubLanguageDetector,
    open: (app) => app.page.locator('.HeaderActions').getByRole('button', { name: 'Translate' })
      .click({ timeout: DETECTOR_TIMEOUT }),
    anchor: (app) => menuItem(app, 'Choose Another Language'),
    entry: (app) => menuItem(app, 'Hide'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Hide'));
      await expect(app.page.locator('.HeaderActions').getByRole('button', { name: 'Translate' })).toHaveCount(0);
    },
  },
  {
    capability: 'profile',
    open: (app) => app.openSettings(),
    anchor: (app) => settings(app).getByText('Privacy and Security'),
    entry: (app) => settings(app).getByRole('button', { name: 'Edit profile' }),
  },
  {
    capability: 'accountPassword',
    open: (app) => openSettingsScreen(app, 'Privacy and Security'),
    anchor: (app) => settings(app).getByText('Passcode Lock'),
    entry: (app) => settings(app).getByText('Two-Step Verification'),
  },
  {
    capability: 'privacy',
    open: (app) => openSettingsScreen(app, 'Privacy and Security'),
    anchor: (app) => settings(app).getByText('Passcode Lock'),
    entry: (app) => settings(app).getByText('Who can see your Last Seen time?'),
    use: async (app) => {
      await settings(app).getByText('Who can see your Last Seen time?').click();
      await settings(app).locator('.Radio', { hasText: 'My Contacts' }).click();
      await app.goBackInSettings();
      await expect(settings(app).locator(ROW, { hasText: 'Last Seen time' })).toContainText('My Contacts');
    },
  },
  {
    capability: 'blocking',
    open: (app) => openSettingsScreen(app, 'Privacy and Security'),
    anchor: (app) => settings(app).getByText('Passcode Lock'),
    entry: (app) => settings(app).getByText('Blocked Users', { exact: true }),
  },
  {
    capability: 'notifications',
    open: (app) => openSettingsScreen(app, 'Notifications'),
    anchor: (app) => settings(app).getByText('Sound volume'),
    entry: (app) => settings(app).getByText('Notifications for groups'),
  },
  {
    capability: 'folders.edits',
    open: (app) => openSettingsScreen(app, 'Folders'),
    anchor: (app) => settings(app).getByText('Work').first(),
    entry: (app) => settings(app).getByText('Create New Folder'),
  },
  {
    capability: 'sessions.termination',
    open: (app) => openSettingsScreen(app, 'Active Sessions'),
    anchor: (app) => settings(app).getByText('Pixel 9'),
    entry: (app) => settings(app).getByText('Terminate All Other Sessions'),
    use: async (app) => {
      await settings(app).getByText('Terminate All Other Sessions').click();
      await app.page.locator('.Modal').getByRole('button', { name: /Terminate|OK/ }).first().click();
      await expect(settings(app).getByText('Pixel 9')).toHaveCount(0);
    },
  },
  {
    capability: 'sessions.lifetime',
    open: (app) => openSettingsScreen(app, 'Active Sessions'),
    anchor: (app) => settings(app).getByText('Pixel 9'),
    entry: (app) => settings(app).getByText('If inactive for'),
    use: async (app) => {
      await settings(app).getByText('1 week').click();
      await expect(settings(app).getByRole('radio', { name: '1 week' })).toBeChecked();
    },
  },
  {
    capability: 'contacts.edits',
    open: async (app) => {
      await app.openMainMenu();
      await clickMenuItem(menuItem(app, 'Contacts'));
    },
    anchor: (app) => app.page.locator('#LeftColumn .contact-list-item').first(),
    entry: (app) => app.page.locator('#LeftColumn').getByRole('button', { name: 'Create New Contact' }),
  },
  {
    capability: 'emojiStatus',
    without: 'tiers',
    open: async (app) => {
      await app.page.locator('#app-search-input').click();
    },
    anchor: (app) => app.page.locator('.LeftSearch'),
    entry: (app) => app.page.locator('#LeftMainHeader .emoji-status, .StatusButton'),
  },
  {
    capability: 'stickers.search',
    hash: TALK,
    open: (app) => openSymbolMenu(app, 'Stickers'),
    anchor: (app) => app.page.locator('.SymbolMenu .StickerButton'),
    entry: (app) => app.page.locator('.SymbolMenu').getByPlaceholder('Search Stickers'),
  },
  {
    capability: 'stickers.customEmoji',
    hash: TALK,
    open: (app) => openSymbolMenu(app),
    anchor: (app) => app.page.locator('.SymbolMenu .EmojiPicker'),
    entry: (app) => app.page.locator('.SymbolMenu').getByRole('button', { name: 'Garden Emoji' }),
  },
  {
    capability: 'gifs.search',
    hash: TALK,
    open: (app) => openSymbolMenu(app, 'GIFs'),
    anchor: (app) => app.page.locator('.SymbolMenu .GifButton'),
    entry: (app) => app.page.locator('.SymbolMenu').getByPlaceholder('Search GIFs'),
  },
  {
    capability: 'calls.isVideoSupported',
    hash: LEILA,
    open: openHeaderMenu,
    anchor: (app) => menuItem(app, 'Mute...'),
    entry: (app) => menuItem(app, 'Video Call'),
  },
  {
    capability: 'messaging.deletion.memberHistory',
    hash: TALK,
    open: openDeleteDialog,
    anchor: (app) => app.page.locator('.Modal').getByText('Report spam'),
    entry: (app) => app.page.locator('.Modal').getByText('Delete all messages'),
    use: async (app) => {
      await app.page.locator('.Modal').getByText('Delete all messages').click();
      await app.page.locator('.Modal').getByRole('button', { name: 'Proceed' }).click();
      await expect(message(app, OTHER_MESSAGE)).toHaveCount(0);
      await expect(app.messages().filter({ hasText: 'Priya Raman' })).toHaveCount(0);
    },
  },
  {
    capability: 'reactions.moderation',
    hash: TALK,
    open: openDeleteDialog,
    anchor: (app) => app.page.locator('.Modal').getByText('Delete all messages'),
    entry: (app) => app.page.locator('.Modal').getByText('Delete all reactions'),
  },
  {
    capability: 'messaging.dates',
    hash: TALK,
    open: async (app) => {
      await app.settle();
      await app.page.locator('.MiddleHeader').getByRole('button', { name: /^Search/ }).click();
    },
    anchor: (app) => app.page.locator('#MiddleSearch').getByRole('button', { name: 'Filter by user' }),
    entry: (app) => app.page.locator('#MiddleSearch').getByRole('button', { name: 'Jump to Date' }),
    use: async (app) => {
      await app.page.locator('#MiddleSearch').getByRole('button', { name: 'Jump to Date' }).click();
      const calendar = app.page.locator('.CalendarModal');
      await calendar.getByRole('button', { name: 'Previous month' }).click();
      await calendar.getByRole('button', { name: '1', exact: true }).first().click();
      await calendar.getByRole('button', { name: 'Jump to Date' }).click();
      await expect(message(app, 'New sketch: a composer').first()).toBeInViewport();
    },
  },
  {
    capability: 'messaging.autoDelete',
    hash: LEILA,
    open: openHeaderMenu,
    anchor: (app) => menuItem(app, 'Mute...'),
    entry: (app) => menuItem(app, 'Auto-Delete'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Auto-Delete'));
      await clickMenuItem(menuItem(app, '1 week'));
      await expect(app.page.locator('#MiddleColumn').getByRole('button', {
        name: 'You set messages to auto-delete in 1 week',
      })).toBeVisible();
    },
  },
  {
    capability: 'messaging.sendAs',
    hash: TALK,
    anchor: (app) => app.composer(),
    entry: (app) => app.page.locator('#MiddleColumn .send-as-button'),
    use: async (app) => {
      await app.page.locator('#MiddleColumn .send-as-button').click();
      await app.page.locator('.SendAsMenu').getByText('Studio Notes').click();
      await app.settle();
      await app.composer().fill('Posted by the channel');
      await app.page.keyboard.press('Enter');
      await expect(message(app, 'Posted by the channel')).toContainText('Studio Notes');
    },
  },
  {
    capability: 'messaging.noForwards',
    without: 'tiers',
    hash: LEILA,
    open: openHeaderMenu,
    anchor: (app) => menuItem(app, 'Mute...'),
    entry: (app) => menuItem(app, 'Disable Sharing'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Disable Sharing'));
      await app.page.locator('.Modal').getByRole('button', { name: 'Disable Sharing' }).click();
      await expect(app.page.locator('#MiddleColumn').getByRole('button', { name: 'You disabled sharing in this chat' }))
        .toBeVisible();
    },
  },
  {
    capability: 'management.memberTitles',
    hash: TALK,
    open: async (app) => {
      await openProfile(app);
      await profile(app).getByText('Priya Raman').click({ button: 'right' });
    },
    anchor: (app) => menuItem(app, 'Remove from group'),
    entry: (app) => menuItem(app, 'Edit Tag'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Edit Tag'));
      await app.page.locator('.Modal').getByRole('textbox').fill('Illustrator');
      await app.page.locator('.Modal').getByRole('button', { name: 'Edit Tag' }).click();
      await expect(profile(app).getByText('Illustrator')).toBeVisible();
    },
  },
  {
    capability: 'search.publicPosts',
    open: async (app) => {
      await app.page.locator('#app-search-input').click();
    },
    anchor: (app) => app.page.locator('.LeftSearch').getByRole('tab', { name: 'Channels' }),
    entry: (app) => app.page.locator('.LeftSearch').getByRole('tab', { name: 'Posts' }),
    use: async (app) => {
      await app.page.locator('.LeftSearch').getByRole('tab', { name: 'Posts' }).click();
      await app.page.locator('#app-search-input').pressSequentially('sketch');
      await app.page.locator('.LeftSearch').getByRole('button', { name: /^Search/ }).last().click();
      await expect(app.page.locator('.LeftSearch').getByText('Studio Notes').first()).toBeVisible();
    },
  },
  {
    capability: 'folders.tags',
    without: 'tiers',
    open: (app) => openSettingsScreen(app, 'Folders'),
    anchor: (app) => settings(app).getByText('Work').first(),
    entry: (app) => settings(app).getByText('Show Folder Tags'),
    use: async (app) => {
      await settings(app).getByText('Show Folder Tags').click();
      await expect(settings(app).getByRole('checkbox', { name: 'Show Folder Tags' })).toBeChecked();
    },
  },
  {
    capability: 'contacts.notes',
    hash: LEILA,
    open: openProfile,
    anchor: (app) => profile(app).getByText('@leila_ahmadi'),
    entry: (app) => profile(app).getByText('Prefers voice messages in the evening'),
    use: async (app) => {
      await profile(app).getByRole('button', { name: 'Edit' }).click();
      await profile(app).getByLabel('Notes').fill('Works on Thursdays');
      await profile(app).getByRole('button', { name: 'Save' }).click();
      await expect(profile(app).getByText('Works on Thursdays')).toBeVisible();
    },
  },
  {
    capability: 'sessions.options',
    open: async (app) => {
      await openSettingsScreen(app, 'Active Sessions');
      await settings(app).getByText('Pixel 9').click();
    },
    anchor: (app) => app.page.locator('.Modal').getByText('IP Address'),
    entry: (app) => app.page.locator('.Modal').getByText('Incoming Calls'),
    use: async (app) => {
      await app.page.locator('.Modal').getByText('Incoming Calls').click();
      await expect(app.page.locator('.Modal').getByRole('switch', { name: 'Incoming Calls' })).not.toBeChecked();
    },
  },
  {
    capability: 'profile.birthday',
    open: openProfileEditor,
    anchor: (app) => settings(app).getByLabel('Bio'),
    entry: (app) => settings(app).getByText('Birthday', { exact: true }),
    use: async (app) => {
      await settings(app).getByText('Birthday', { exact: true }).click();
      await app.page.locator('.Modal').getByLabel('Day').fill('14');
      await app.page.locator('.Modal').getByLabel('Month').click();
      await app.page.getByText('March', { exact: true }).click();
      await app.page.locator('.Modal').getByRole('button', { name: 'Save' }).click();
      await expect(settings(app).getByRole('button', { name: 'Birthday March 14' })).toBeVisible();
    },
  },
  {
    capability: 'profile.channel',
    open: openProfileEditor,
    anchor: (app) => settings(app).getByLabel('Bio'),
    entry: (app) => settings(app).getByText('Personal Channel'),
    use: async (app) => {
      await settings(app).getByText('Add your channel').click();
      await app.page.locator('.Modal').getByText('Studio Notes').click();
      await expect(settings(app).getByText('Studio Notes')).toBeVisible();
    },
  },
  {
    capability: 'profile.handleOrder',
    open: openProfileEditor,
    anchor: (app) => settings(app).getByText('@nika_draws', { exact: true }).filter({ visible: true }),
    entry: (app) => settings(app).getByText('Drag and drop links'),
    use: async (app) => {
      await settings(app).getByRole('button', { name: /^@nika_draws/ }).click();
      await app.page.locator('.Modal').getByRole('button', { name: 'Hide' }).click();
      await expect(settings(app).getByText('inactive', { exact: true })).toBeVisible();
    },
  },
  {
    capability: 'profile.music',
    open: async (app) => {
      await app.openChat('Saved Messages');
      await openMessageMenu(app, 'Focus Tone');
    },
    anchor: (app) => menuItem(app, 'Reply'),
    entry: (app) => menuItem(app, 'Add to Profile'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'Add to Profile'));
      await expect(app.page.locator('.Notification')).toBeVisible();
    },
  },
  {
    capability: 'accountPassword.recoveryEmail',
    open: async (app) => {
      await openSettingsScreen(app, 'Privacy and Security');
      await settings(app).getByText('Two-Step Verification').click();
      await settings(app).getByRole('button', { name: 'Set Password' }).click();
      await submitPasswordStep(app, 'Enter your new password', PASSWORD);
      await submitPasswordStep(app, 'Re-enter your password', PASSWORD);
      await submitPasswordStep(app, 'Hint', 'Tea');
    },
    anchor: (app) => settings(app).getByText(/Recovery Email|Password set/i),
    entry: (app) => settings(app).getByLabel('Recovery Email'),
    use: async (app) => {
      await submitPasswordStep(app, 'Recovery Email', 'nika@example.org');
      await settings(app).getByLabel('Code').filter({ visible: true }).fill(MEMORY_AUTH_CODE);
      await expect(settings(app).getByText('Password Set!').filter({ visible: true })).toBeVisible();
    },
  },
  {
    capability: 'privacy.autoArchive',
    open: (app) => openSettingsScreen(app, 'Privacy and Security'),
    anchor: (app) => settings(app).getByText('Passcode Lock'),
    entry: (app) => settings(app).getByText('Archive and Mute', { exact: true }),
    use: async (app) => {
      await settings(app).getByText('Archive and Mute', { exact: true }).click();
      await expect(settings(app).getByRole('checkbox', { name: 'Archive and Mute' })).toBeChecked();
    },
  },
  {
    capability: 'privacy.readTime',
    open: async (app) => {
      await openSettingsScreen(app, 'Privacy and Security');
      await settings(app).getByText('Who can see your Last Seen time?').click();
      await settings(app).locator('.Radio', { hasText: 'My Contacts' }).click();
    },
    anchor: (app) => settings(app).getByRole('radio', { name: 'My Contacts' }),
    entry: (app) => settings(app).getByText('Hide Read Time'),
    use: async (app) => {
      await settings(app).getByText('Hide Read Time').click();
      await expect(settings(app).getByRole('checkbox', { name: 'Hide Read Time' })).toBeChecked();
    },
  },
  {
    capability: 'notifications.contactJoined',
    open: (app) => openSettingsScreen(app, 'Notifications'),
    anchor: (app) => settings(app).getByText('Pinned Messages'),
    entry: (app) => settings(app).getByText(`Contact joined ${BRAND.name}`),
    use: async (app) => {
      const row = settings(app).getByRole('checkbox', { name: `Contact joined ${BRAND.name}` });
      const wasOn = await row.isChecked();
      await settings(app).getByText(`Contact joined ${BRAND.name}`).click();
      await expect(row).toBeChecked({ checked: !wasOn });
    },
  },
  {
    capability: 'wallpapers',
    open: openWallpapers,
    anchor: (app) => settings(app).getByText('Set a color'),
    entry: (app) => settings(app).locator('.WallpaperTile'),
    use: async (app) => {
      await settings(app).locator('.WallpaperTile').first().click();
      await expect(settings(app).locator('.WallpaperTile.selected')).toHaveCount(1);
    },
  },
  {
    capability: 'wallpapers.uploads',
    open: openWallpapers,
    anchor: (app) => settings(app).getByText('Set a color'),
    entry: (app) => settings(app).getByText('Upload image'),
    use: async (app) => {
      await expect(settings(app).locator('.WallpaperTile').first()).toBeVisible();
      const count = await settings(app).locator('.WallpaperTile').count();
      const chooser = app.page.waitForEvent('filechooser');
      await settings(app).getByText('Upload image').click();
      await (await chooser).setFiles(STORY_PICTURE);
      await expect(settings(app).locator('.WallpaperTile')).toHaveCount(count + 1);
    },
  },
  {
    capability: 'stories.stealth',
    without: 'tiers',
    open: async (app) => {
      await openStoryRibbon(app);
      await app.page.locator('#StoryRibbon').getByText('Hana').click({ button: 'right' });
    },
    anchor: (app) => menuItem(app, 'Open Profile'),
    entry: (app) => menuItem(app, 'View Anonymously'),
    use: async (app) => {
      await clickMenuItem(menuItem(app, 'View Anonymously'));
      await app.page.locator('.Modal').getByRole('button', { name: 'Enable and open the story' }).click();
      await expect(app.page.locator('.Notification')).toContainText('Stealth Mode');
    },
  },
  {
    capability: 'gifts.acceptance',
    without: 'tiers',
    open: async (app) => {
      await openSettingsScreen(app, 'Privacy and Security');
      await settings(app).locator(ROW, { hasText: /^Gifts/ }).click();
    },
    anchor: (app) => settings(app).getByText('Who can display gifts on my profile?'),
    entry: (app) => settings(app).getByText('Accepted gift types'),
    use: async (app) => {
      await settings(app).getByText('Unique', { exact: true }).click();
      await expect(settings(app).getByRole('switch', { name: 'Unique' })).not.toBeChecked();
    },
  },
  {
    capability: 'webSessions',
    open: (app) => openSettingsScreen(app, 'Privacy and Security'),
    anchor: (app) => settings(app).getByText('Passcode Lock'),
    entry: (app) => settings(app).getByText('Active Websites'),
    use: async (app) => {
      await settings(app).getByText('Active Websites').click();
      await settings(app).getByText('Disconnect All Websites').click();
      await app.page.locator('.Modal').getByRole('button', { name: 'Confirm' }).click();
      await expect(settings(app).getByText('Disconnect All Websites')).toHaveCount(0);
    },
  },
  {
    capability: 'accountDeletion',
    open: (app) => openSettingsScreen(app, 'Privacy and Security'),
    anchor: (app) => settings(app).getByText('Passcode Lock'),
    entry: (app) => settings(app).getByText('If away for'),
    use: async (app) => {
      await settings(app).getByText('If away for').click();
      await app.page.locator('.Modal').getByText('6 months').click();
      await app.page.locator('.Modal').getByRole('button', { name: 'Save' }).click();
      await expect(settings(app).locator(ROW, { hasText: 'If away for' })).toContainText('6 month');
    },
  },
  {
    capability: 'recommendations',
    hash: NOTES,
    open: openProfile,
    anchor: (app) => profile(app).getByRole('tab', { name: 'Media' }),
    entry: (app) => profile(app).getByRole('tab', { name: 'Similar Channels' }),
    use: async (app) => {
      await profile(app).getByRole('tab', { name: 'Similar Channels' }).click();
      await expect(profile(app).getByText('Field Notes')).toBeVisible();
    },
  },
];

test.describe('families on', () => {
  runOnlyIn('desktop-light');

  SURFACES.forEach(({
    capability, without, hash, prepare, open, anchor, entry, use,
  }) => {
    test(capability, { tag: `@cap:${capability}` }, async ({ app }) => {
      await prepare?.(app);
      await app.openMain(hash, { disabledCapabilities: without ? [without] : undefined });
      await open?.(app);
      await expect(anchor(app).first()).toBeVisible();
      await expect(entry(app).first()).toBeVisible();
      await use?.(app);
    });
  });
});

test.describe('families off', () => {
  runOnlyIn('desktop-light');

  SURFACES.forEach(({
    capability, without, hash, prepare, open, anchor, entry, isNeverIdle,
  }) => {
    test(capability, { tag: `@cap-off:${capability}` }, async ({ app }) => {
      await prepare?.(app);
      await app.openMain(hash, { disabledCapabilities: without ? [capability, without] : [capability] });
      await open?.(app);
      await expect(anchor(app).first()).toBeVisible();
      await app.settle({ shouldIgnoreSpinners: isNeverIdle });
      await expect(entry(app).filter({ visible: true })).toHaveCount(0);
    });
  });
});

function message(app: AppDriver, text: string) {
  return app.messages().filter({ hasText: text });
}

function feed(app: AppDriver) {
  return app.page.locator('#MiddleColumn');
}

async function openFeed(app: AppDriver) {
  await app.page.locator('#LeftColumn').getByRole('button', { name: 'News', exact: true }).click();
  await app.settle();
}

function addStoryButton(app: AppDriver) {
  return app.page.locator('#StoryRibbon').getByRole('button', { name: 'Add Story', exact: true });
}

function publisher(app: AppDriver) {
  return app.page.locator('.Modal').last();
}

async function openStoryRibbon(app: AppDriver) {
  await app.page.getByRole('button', { name: 'Open Story List' }).click();
  await app.settle();
}

async function openStoryEditor(app: AppDriver) {
  const chooser = app.page.waitForEvent('filechooser');
  await addStoryButton(app).click();
  await (await chooser).setFiles(STORY_PICTURE);
  await expect(app.page.getByText('New Story', { exact: true }).first()).toBeVisible();
  await app.settle();
}

async function openStoryPublisher(app: AppDriver) {
  await app.page.getByRole('button', { name: 'Next' }).click();
  await expect(publisher(app).getByText('Who can view your story')).toBeVisible();
  await app.settle();
}

function menuItem(app: AppDriver, name: string) {
  return app.page.getByRole('menuitem', { name, exact: true });
}

function profile(app: AppDriver) {
  return app.page.locator('#RightColumn');
}

function settings(app: AppDriver) {
  return app.page.locator('#Settings');
}

async function openMessageMenu(app: AppDriver, text: string) {
  await scrollToMessage(app, text);
  await message(app, text).first().locator('.message-content').click({ button: 'right' });
}

async function scrollToMessage(app: AppDriver, text: string) {
  const list = app.page.locator('#MiddleColumn .MessageList').last();
  await expect(app.messages().first()).toBeVisible();
  await expect(async () => {
    await list.evaluate((element) => {
      element.scrollTop = 0;
    });
    await expect(message(app, text).first()).toBeAttached({ timeout: 500 });
  }).toPass();
  await message(app, text).first().scrollIntoViewIfNeeded();
  await app.settle();
}

async function openHeaderMenu(app: AppDriver) {
  await app.settle();
  await app.page.locator('.MiddleHeader').getByRole('button', { name: 'More options' }).click();
}

async function openProfile(app: AppDriver) {
  await app.settle();
  await app.page.locator('.MiddleHeader .ChatInfo').click();
}

async function openManagement(app: AppDriver) {
  await openProfile(app);
  await profile(app).getByRole('button', { name: 'Edit' }).click();
}

async function openAttachMenu(app: AppDriver) {
  await app.settle();
  await app.page.locator('#MiddleColumn').getByRole('button', { name: 'Add attachment' }).hover();
}

async function closeAttachMenu(app: AppDriver) {
  // The menu hears clicks outside only once it is drawn
  await app.settle();
  await app.page.locator('.MiddleHeader').click({ position: { x: 1, y: 1 }, force: true });
  await expect(menuItem(app, 'File')).toHaveCount(0);
}

async function openChatMenu(app: AppDriver) {
  await app.chatListItem('Alex Morgan').first().click({ button: 'right' });
}

async function openReadChatMenu(app: AppDriver) {
  await app.chatListItem('Helper').first().click({ button: 'right' });
}

// Stands in for the detector of the browser, which the test browsers lack
function stubLanguageDetector(app: AppDriver) {
  return app.page.addInitScript(() => {
    Object.assign(window, {
      LanguageDetector: {
        create: () => Promise.resolve({
          detect: () => Promise.resolve([{ detectedLanguage: 'de', confidence: 1 }]),
        }),
      },
    });
  });
}

async function openSettingsScreen(app: AppDriver, title: string) {
  await app.openSettings();
  await settings(app).locator(ROW, { hasText: title }).first().click();
  await app.settle();
}

async function openSymbolMenu(app: AppDriver, tab?: string) {
  await app.settle();
  await app.page.locator('#MiddleColumn').getByRole('button', { name: 'Choose emoji, sticker or GIF' }).hover();
  await expect(app.page.locator('.SymbolMenu .SymbolMenu-footer')).toBeVisible();
  if (!tab) return;

  await app.settle({ shouldIgnoreSpinners: true });
  await app.page.locator('.SymbolMenu .SymbolMenu-footer').getByRole('button', { name: tab, exact: true }).click();
}

async function openDeleteDialog(app: AppDriver) {
  await openMessageMenu(app, OTHER_MESSAGE);
  await clickMenuItem(menuItem(app, 'Delete'));
  await app.settle();
  await app.page.locator('.Modal .Checkbox', { hasText: 'Delete all from' }).getByRole('button').click();
  await app.settle();
}

async function openProfileEditor(app: AppDriver) {
  await app.openSettings();
  await settings(app).getByRole('button', { name: 'Edit profile' }).click();
  await app.settle();
}

async function openWallpapers(app: AppDriver) {
  await openSettingsScreen(app, 'General Settings');
  await settings(app).getByText('Chat Wallpaper').click();
  await app.settle();
}

async function submitPasswordStep(app: AppDriver, label: string, value: string) {
  // While the steps slide, the button of the last one is on the screen too
  const form = settings(app).locator('form').filter({ has: app.page.getByLabel(label) });
  await form.getByLabel(label).fill(value);
  await form.getByRole('button', { name: 'Continue' }).click();
  await app.settle();
}
