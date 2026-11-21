// SPDX-License-Identifier: GPL-3.0-only

import { MEMORY_AUTH_CODE, MEMORY_AUTH_PASSWORD, MEMORY_PHONE_NUMBERS } from '@laleo/adapter-memory';

import type { AppDriver } from '../e2e/support/app';

import { expect, test } from '../e2e/support/app';
import { clickMenuItem } from '../e2e/support/menu';
import { SITE_PATH } from './address';

const TOUR = 'Tour';
const CONTACT = 'Alex Morgan';
const READY_TIMEOUT = 20_000;

// Nobody has signed in or been here before
test.use({ isLoggedIn: false });

test('a first visit starts inside the app, and people answer', async ({ app }) => {
  const problems = watchForProblems(app);
  await openSite(app);

  // The tour is open next to the chat list, or waits on top of it on a phone
  if (isPhone()) await app.openChat(TOUR);
  await expect(app.messages().first()).toContainText('Welcome to Laleo');
  await app.settle();
  if (isPhone()) await app.page.locator('.MiddleHeader').getByRole('button', { name: 'Back' }).click();

  await app.openChat(CONTACT);
  const countBefore = await app.messages().count();
  await app.composer().fill('Hello from the demo');
  await app.submitComposer();
  await expect(app.page.locator('.MiddleHeader')).toContainText('typing');
  await expect(app.messages()).toHaveCount(countBefore + 2);
  await expect(app.messages().last()).not.toContainText('Hello from the demo');

  await test.step('all of it lives below the path of the site', async () => {
    const scope = await app.page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(new URL(scope).pathname).toBe(SITE_PATH);
    expect(problems).toEqual([]);
  });

  // The service worker keeps what passes through it, which is everything from the second start on
  await test.step('the third start works offline', async () => {
    await app.page.reload();
    await expect(app.chatListItem(CONTACT).first()).toBeAttached({ timeout: READY_TIMEOUT });
    await app.page.waitForLoadState('networkidle');
    await app.page.context().setOffline(true);
    await app.page.reload();
    await expect(app.chatListItem(CONTACT).first()).toBeAttached({ timeout: READY_TIMEOUT });
  });
});

test('a visitor who logs out can sign in again, or skip it', async ({ app }) => {
  const problems = watchForProblems(app);
  const card = app.page.getByRole('complementary', { name: 'This is a demo' });
  await openSite(app);
  await expect(card).toBeHidden();

  await logOut(app);
  await expect(card).toContainText(MEMORY_AUTH_CODE);
  await expect(card).toContainText(MEMORY_AUTH_PASSWORD);

  const phoneForm = app.page.locator('#auth-phone-number-form');
  if (!isPhone()) await app.page.getByRole('button', { name: 'Log in by phone number' }).click();
  await phoneForm.locator('#sign-in-phone-number').fill(MEMORY_PHONE_NUMBERS.direct);
  await phoneForm.getByRole('button', { name: 'Next' }).click();
  await app.page.locator('#sign-in-code').fill(MEMORY_AUTH_CODE);
  await expect(app.page.locator('#Main')).toBeVisible({ timeout: READY_TIMEOUT });
  await expect(card).toBeHidden();

  // A reload keeps the visitor on the sign-in screens
  await logOut(app);
  await app.page.reload();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Skip to the chats' }).click();
  await expect(app.chatListItems().first()).toBeVisible({ timeout: READY_TIMEOUT });
  expect(problems).toEqual([]);
});

test('a link to a chat wins over the tour', async ({ app }) => {
  await app.page.goto('./#-1000000000101');
  await expect(app.page.locator('.MiddleHeader')).toContainText('Design Guild', { timeout: READY_TIMEOUT });
});

async function openSite(app: AppDriver) {
  await app.page.goto('./');
  await expect(app.chatListItem(TOUR).first()).toBeAttached({ timeout: READY_TIMEOUT });
}

async function logOut(app: AppDriver) {
  await app.settle();
  await app.openSettings();
  await app.page.locator('#Settings').getByRole('button', { name: 'More' }).click();
  await clickMenuItem(app.page.getByRole('menuitem', { name: 'Log Out' }));
  await app.page.getByRole('dialog').getByRole('button', { name: 'Log Out' }).click();
  await expect(app.page.locator('.Auth')).toBeVisible({ timeout: READY_TIMEOUT });
  // The closing settings step back in the browser's history, which cancels a reload that starts just before
  await app.settle();
}

function isPhone() {
  return test.info().project.name === 'phone';
}

// Missing files, requests that leave the path of the site, and errors. The list stays live.
function watchForProblems({ page }: AppDriver) {
  const problems: string[] = [];
  page.context().on('response', (response) => {
    if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
  });
  page.context().on('request', (request) => {
    const { protocol, pathname } = new URL(request.url());
    if (protocol.startsWith('http') && !pathname.startsWith(SITE_PATH)) problems.push(`Outside: ${request.url()}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return problems;
}
