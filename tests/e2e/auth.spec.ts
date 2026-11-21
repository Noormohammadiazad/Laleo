// SPDX-License-Identifier: GPL-3.0-only

import {
  MEMORY_AUTH_CODE, MEMORY_AUTH_PASSWORD, MEMORY_AUTH_PASSWORD_HINT, MEMORY_PHONE_NUMBERS,
} from '@laleo/adapter-memory';
import { generateKeyPairSync, randomBytes } from 'node:crypto';

import type { AppDriver } from './support/app';

import { expect, test } from './support/app';

const WRONG_CODE = '11111';
const PASSKEY_USER_HANDLE = 'laleo-memory-user';

test.use({ isLoggedIn: false });

test.describe('auth flows', { tag: '@cap:auth' }, () => {
  test('QR code, phone number, code and the main screen', async ({ app }) => {
    await app.page.goto('/');
    const qrForm = app.page.locator('#auth-qr-form');
    const phoneForm = app.page.locator('#auth-phone-number-form');
    await expect(qrForm.or(phoneForm)).toBeVisible();

    // Like the real client, the backend opens on QR login unless the platform is iOS or Android
    if (await qrForm.isVisible()) {
      await app.snap('auth-qr');
      await app.page.getByRole('button', { name: 'Log in by phone number' }).click();
    }

    await expect(phoneForm).toBeVisible();
    await app.snap('auth-phone');

    await submitPhone(app, MEMORY_PHONE_NUMBERS.direct);
    await expect(app.page.locator('#auth-code-form')).toBeVisible();
    await app.snap('auth-code');

    await app.page.locator('#sign-in-code').fill(WRONG_CODE);
    await expect(app.page.locator('#auth-code-form')).toContainText('Invalid code');
    await app.snap('auth-code-error');

    await app.page.locator('#sign-in-code').fill(MEMORY_AUTH_CODE);
    await expect(app.page.locator('#Main')).toBeVisible();
  });

  test('two-step password', async ({ app }) => {
    await openPhoneForm(app);
    await submitPhone(app, MEMORY_PHONE_NUMBERS.withPassword);
    await app.page.locator('#sign-in-code').fill(MEMORY_AUTH_CODE);

    await expect(app.page.locator('#auth-password-form')).toBeVisible();
    await expect(app.page.locator('#auth-password-form')).toContainText(MEMORY_AUTH_PASSWORD_HINT);
    await app.snap('auth-password');

    await app.page.locator('#sign-in-password').fill(MEMORY_AUTH_PASSWORD);
    await app.page.locator('#auth-password-form').getByRole('button', { name: 'Next' }).click();
    await expect(app.page.locator('#Main')).toBeVisible();
  });

  test('registration', async ({ app }) => {
    await openPhoneForm(app);
    await submitPhone(app, MEMORY_PHONE_NUMBERS.withRegistration);
    await app.page.locator('#sign-in-code').fill(MEMORY_AUTH_CODE);

    await expect(app.page.locator('#auth-registration-form')).toBeVisible();
    await app.snap('auth-registration');

    await app.page.locator('#registration-first-name').fill('Ava');
    await app.page.locator('#registration-last-name').fill('Rahimi');
    await app.page.locator('#auth-registration-form button[type="submit"]').click();
    await expect(app.page.locator('#Main')).toBeVisible();
  });

  // The backend offers a passkey on the first screen; Chromium's virtual authenticator answers the ceremony
  test('passkey', async ({ app }) => {
    await addVirtualPasskey(app);
    await app.page.goto('/');
    await app.page.getByRole('button', { name: 'Log in with Passkey' }).click();
    await expect(app.page.locator('#Main')).toBeVisible();
  });
});

test.describe('account slots', { tag: '@cap:auth' }, () => {
  test.use({ isLoggedIn: true });

  // Each slot has its own runtime, storage and session. The phone screen already sends a known number to its slot;
  // a passkey sign-in as a user of another slot is caught by the runtime and returns there too.
  test('a new slot signed in as an existing account returns to its slot', async ({ app }) => {
    await app.openMain();
    await app.openMainMenu();
    const addAccountUrl = await app.page.getByRole('link', { name: 'Add Account' }).getAttribute('href');
    expect(addAccountUrl).toContain('account=2');

    await addVirtualPasskey(app);
    await app.page.goto(addAccountUrl!);
    await app.page.getByRole('button', { name: 'Log in with Passkey' }).click();

    await expect(app.page).not.toHaveURL(/account=2/);
    await expect(app.page.locator('#Main')).toBeVisible();
  });
});

async function addVirtualPasskey(app: AppDriver) {
  const session = await app.page.context().newCDPSession(app.page);
  await session.send('WebAuthn.enable');
  const { authenticatorId } = await session.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  await session.send('WebAuthn.addCredential', {
    authenticatorId,
    credential: {
      credentialId: randomBytes(16).toString('base64'),
      isResidentCredential: true,
      rpId: new URL(test.info().project.use.baseURL!).hostname,
      privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
      userHandle: Buffer.from(PASSKEY_USER_HANDLE).toString('base64'),
      signCount: 0,
    },
  });
}

async function openPhoneForm(app: AppDriver) {
  await app.page.goto('/');
  const qrForm = app.page.locator('#auth-qr-form');
  const phoneForm = app.page.locator('#auth-phone-number-form');
  await expect(qrForm.or(phoneForm)).toBeVisible();
  if (await qrForm.isVisible()) {
    await app.page.getByRole('button', { name: 'Log in by phone number' }).click();
  }
  await expect(phoneForm).toBeVisible();
}

async function submitPhone(app: AppDriver, phoneNumber: string) {
  const input = app.page.locator('#sign-in-phone-number');
  await input.fill(phoneNumber);
  await app.page.locator('#auth-phone-number-form button[type="submit"]').click();
}
