// SPDX-License-Identifier: GPL-3.0-only

import type { Locator } from '@playwright/test';

import type { AppDriver } from './support/app';

import {
  expect, ROW, runOnlyIn, test,
} from './support/app';
import { clickMenuItem } from './support/menu';

// The wallet, checkout and gifts against the memory adapter's four assets: Lightning sats (invoices), an eCash mint's
// sats (bearer tokens), a dollar token and a coin (addresses). Its formats are its own: `lnfix1<amount>n<id>` for
// invoices, `0x` with 40 hex digits for dollar-token addresses, and handles of users for their coin address.
const PAYABLE_INVOICE = 'lightning:lnfix12500nabc';
const DOLLAR_ADDRESS = `0x${'1'.repeat(40)}`;
const DOMAIN_HANDLE = 'alex@laleo.test';
const FIRST_COLLECTIBLE = 'Comet #7';
const CLOSE_WAIT_MS = 1000;
const CHECKOUT_WAIT_MS = 1000;

async function openWallet(app: AppDriver) {
  await app.openMainMenu();
  await clickMenuItem(app.page.getByRole('menuitem', { name: 'Money' }));
  const dialog = app.page.locator('dialog[open]').first();
  await expect(dialog.getByText('125,000 sat')).toBeVisible();
  return dialog;
}

async function openWalletSettings(app: AppDriver) {
  const dialog = await openWallet(app);
  await dialog.getByRole('button', { name: 'Settings' }).click();
  await expect(dialog.getByText('What is Money?')).toBeVisible();
  return dialog;
}

async function openConnectedApps(app: AppDriver) {
  const dialog = await openWalletSettings(app);
  await dialog.getByRole('button', { name: 'Connected Apps' }).click();
  await expect(dialog.getByText('Active connections')).toBeVisible();
  return dialog;
}

async function openFirstCollectible(app: AppDriver) {
  const dialog = await openWallet(app);
  await dialog.getByText('Collectibles', { exact: true }).first().click();
  await dialog.getByRole('button', { name: FIRST_COLLECTIBLE }).click();
  await expect(dialog.getByText('312/1,000 issued')).toBeVisible();
  return dialog;
}

async function openAlexProfile(app: AppDriver) {
  await app.openChat('Alex Morgan');
  await app.page.locator('.MiddleHeader .ChatInfo').click();
  const profile = app.page.locator('#RightColumn');
  await expect(profile.getByText('+1 555 000 0203')).toBeVisible();
  return profile;
}

async function fillRecipient(dialog: Locator, text: string) {
  await dialog.getByRole('button', { name: 'Send', exact: true }).first().click();
  await dialog.getByLabel('Address, name, invoice or token').fill(text);
}

// The amount takes the focus as the screen opens, which would pull it out of the comment while the test types there
async function sendPayment(dialog: Locator, buttonName: string) {
  await dialog.getByRole('button', { name: buttonName }).click();
  await dialog.getByRole('dialog', { name: 'Confirm transaction' }).getByRole('button', { name: buttonName }).click();
}

async function fillPayment(dialog: Locator, amount: string, comment: string) {
  const amountField = dialog.getByRole('textbox', { name: 'Amount' });
  await expect(amountField).toBeFocused();
  await amountField.fill(amount);
  const commentField = dialog.getByLabel('Comment (optional)');
  await commentField.fill(comment);
  await expect(commentField).toHaveValue(comment);
}

async function openPlans(app: AppDriver) {
  await app.openSettings();
  await app.page.locator(`#Settings ${ROW}`, { hasText: 'Premium' }).click();
  const subscribe = app.page.getByRole('button', { name: /^Subscribe/ });
  await expect(subscribe).toBeVisible();
  return subscribe;
}

test.describe('wallet', () => {
  runOnlyIn('desktop-light', 'mobile-dark');

  test('balances in every asset, and an invoice paid to the user', { tag: '@cap:wallet' }, async ({ app }) => {
    await app.openMain();
    const dialog = await openWallet(app);
    await expect(dialog.getByText('Test Coin')).toBeVisible();
    await expect(dialog.getByText('3.14 TCN')).toBeVisible();
    await expect(dialog.getByText('Demo Mint')).toBeVisible();

    await dialog.getByRole('button', { name: 'Add Funds' }).click();
    // The main screen stays mounted under the receive screen, which lists its assets as a group of its own
    const assets = dialog.getByRole('group', { name: 'Choose what to receive.' });
    await assets.getByText('Lightning', { exact: true }).click();
    await dialog.getByRole('textbox', { name: 'Amount' }).fill('700');
    await dialog.getByRole('button', { name: 'Create Invoice' }).click();
    await expect(dialog.getByText(/Waiting for payment/)).toBeVisible();

    await app.runEvent('walletSettle');
    await expect(dialog.getByText('Received')).toBeVisible();
    await expect(dialog.getByText('700 sat', { exact: true })).toBeVisible();
  });

  test('an invoice and an address paid from the wallet', { tag: '@cap:wallet' }, async ({ app }) => {
    await app.openMain();
    const dialog = await openWallet(app);

    await fillRecipient(dialog, PAYABLE_INVOICE);
    await expect(dialog.getByText('2,500 sat')).toBeVisible();
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await expect(dialog.getByText('Network fee: 25 sat')).toBeVisible();
    await sendPayment(dialog, 'Pay 2,500 sat');
    await expect(dialog.getByText('122,475 sat')).toBeVisible();

    await fillRecipient(dialog, DOLLAR_ADDRESS);
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await dialog.getByRole('textbox', { name: 'Amount' }).fill('1.5');
    await expect(dialog.getByText('Network fee: 0.02 tUSD')).toBeVisible();
    await sendPayment(dialog, 'Send 1.5 tUSD');
    await expect(dialog.getByText('46.73 tUSD')).toBeVisible();
  });

  test('a domain handle, a scanned code and an unknown text as the recipient', { tag: '@cap:wallet' }, async ({
    app,
  }) => {
    // The fake camera shows no code, so the browser's detector is replaced with one that sees an invoice
    await app.page.addInitScript((invoice) => {
      class BarcodeDetector {
        static getSupportedFormats = () => Promise.resolve(['qr_code']);
        detect = () => Promise.resolve([{ rawValue: invoice }]);
      }
      Object.assign(window, { BarcodeDetector });
    }, PAYABLE_INVOICE);
    await app.openMain();
    const dialog = await openWallet(app);

    await fillRecipient(dialog, DOMAIN_HANDLE);
    await expect(dialog.getByRole('button', { name: /Alex Morgan.*last seen/ }).last()).toBeVisible();
    await dialog.getByLabel('Address, name, invoice or token').fill('nobody-has-this-name');
    await expect(dialog.getByText(/This is not an address, invoice or token/)).toBeVisible();

    await dialog.getByLabel(/Address, name|This is not/).fill('');
    await dialog.getByRole('button', { name: 'Scan QR Code' }).click();
    await expect(dialog.getByText('2,500 sat')).toBeVisible();
  });

  test('a bearer token issued from the eCash balance', { tag: '@cap:wallet' }, async ({ app }) => {
    await app.openMain();
    const dialog = await openWallet(app);

    await dialog.getByText('eCash', { exact: true }).click();
    await dialog.getByRole('button', { name: 'Send as Token' }).click();
    await dialog.getByRole('textbox', { name: 'Amount' }).fill('1000');
    await dialog.getByRole('button', { name: 'Create Token for 1,000 sat' }).click();
    await expect(dialog.getByText('Token created')).toBeVisible();
    await expect(dialog.getByText(/claim it/)).toBeVisible();
  });

  test('balances in another currency', { tag: '@cap:wallet' }, async ({ app }) => {
    await app.openMain();
    const dialog = await openWalletSettings(app);
    await dialog.getByText('Currency', { exact: true }).click();
    await dialog.getByText('Euro').click();
    await dialog.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(dialog.getByText('€60.00')).toBeVisible();
  });

  test('a payment and a payment link in a chat', { tag: '@cap:wallet' }, async ({ app }) => {
    await app.openMain();
    await app.openChat('لیلا احمدی');
    await app.runEvent('incomingPayment');
    await expect(app.page.locator('.MessageList').getByText('For the tickets')).toBeVisible();
    await expect(app.page.getByText(/sent you 0\.5 TCN/).first()).toBeVisible();

    await app.messages().getByText('lightning:lnfix14200nlunch').click();
    await clickMenuItem(app.page.getByRole('menuitem', { name: 'Open in Wallet' }));
    const dialog = app.page.locator('dialog[open]').first();
    await expect(dialog.getByText('4,200 sat', { exact: true }).first()).toBeVisible();
  });
});

test.describe('wallet parts', () => {
  runOnlyIn('desktop-light');

  test('the recovery phrase', { tag: '@cap:wallet.hasRecoveryPhrase' }, async ({ app }) => {
    await app.openMain();
    const dialog = await openWalletSettings(app);
    await dialog.getByText('Show Secret Phrase').click();
    await expect(dialog.getByText(/^Never share/)).toBeVisible();
    // The settings screen leaves with its slide, and its row has the same text
    const showButton = dialog.getByRole('button', { name: 'Show Secret Phrase' });
    await expect(showButton).toHaveCount(1);
    await showButton.click();
    await expect(dialog.getByText('orbit')).toBeVisible();
    await expect(dialog.getByText('glance')).toBeVisible();
  });

  test('new keys while the backup goes off', {
    tag: ['@cap:wallet.backup', '@cap:wallet.keyRotation'],
  }, async ({ app }) => {
    await app.openMain();
    const dialog = await openWalletSettings(app);
    await dialog.getByRole('button', { name: 'Disable Backup' }).click();
    await dialog.getByText('Update Secret Phrase').click();
    await expect(dialog.getByText(/^Network fee/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Disable', exact: true }).click();
    await expect(dialog.getByText(/current|new/i).first()).toBeVisible();
  });

  test('a wallet kept on the device takes over', { tag: '@cap:wallet.multiWallet' }, async ({ app }) => {
    await app.openMain();
    const dialog = await openWallet(app);
    await expect(dialog.getByText('You also have 0.75 TCN in old wallets')).toBeVisible();
    await dialog.getByRole('button', { name: 'Settings' }).click();
    await expect(dialog.getByText('Previous wallets')).toBeVisible();
    await dialog.locator('button[aria-label="Import This Wallet"]').click();
    await expect(app.page.getByText('Switch Wallet?')).toBeVisible();
  });

  test('a collectible moves to the gifts and back', { tag: '@cap:wallet.collectibles' }, async ({ app }) => {
    await app.openMain();
    const dialog = await openFirstCollectible(app);
    await dialog.getByRole('button', { name: 'Transfer' }).last().click();
    await dialog.getByText('Move to My Gifts').click();
    await app.page.getByRole('button', { name: 'Move', exact: true }).click();
    await expect(app.page.getByText('Gift moved to your account.')).toBeVisible();
    await dialog.getByText('Collectibles', { exact: true }).first().click();
    await expect(dialog.getByRole('button', { name: FIRST_COLLECTIBLE })).toHaveCount(0);

    await expect(async () => {
      await app.page.keyboard.press('Escape');
      await expect(app.page.locator('dialog[open]')).toHaveCount(0, { timeout: CLOSE_WAIT_MS });
    }).toPass();
    await app.openMainMenu();
    await clickMenuItem(app.page.getByRole('menuitem', { name: 'My Profile' }));
    const profile = app.page.locator('#RightColumn');
    await profile.getByText('Gifts', { exact: true }).first().click();
    await profile.getByText('1 of 1K').click();
    await app.page.getByRole('button', { name: 'transfer' }).click();
    await app.page.getByText('Move to My Wallet').click();
    await expect(app.page.getByText(/^Network fee: 0\.00005/)).toBeVisible();
    await app.page.getByRole('button', { name: 'Move', exact: true }).click();
    await expect(profile.getByText('1 of 1K')).toHaveCount(0);
  });

  test('an app connects by its link, and another is disconnected', { tag: '@cap:wallet.connections' }, async ({
    app,
  }) => {
    await app.openMain();
    const dialog = await openConnectedApps(app);
    await expect(dialog.getByText('Ledger Lane')).toBeVisible();

    await dialog.getByRole('button', { name: 'Connect with a Link' }).click();
    await app.page.getByLabel('Connection link').fill('testconnect:podfan');
    await app.page.getByRole('button', { name: 'Continue' }).last().click();
    await expect(dialog.getByText('Connect Money', { exact: true })).toBeVisible();
    await expect(dialog.getByText(/spend up to 10,000 sat per month/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog.getByText('Active connections')).toBeVisible();

    await dialog.getByRole('button', { name: 'Connect with a Link' }).click();
    await app.page.getByLabel('Connection link').fill('testconnect:shop');
    await app.page.getByRole('button', { name: 'Continue' }).last().click();
    await dialog.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(app.page.getByText('Connected to Pocket Shop')).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Pocket Shop/ })).toBeVisible();

    await dialog.getByRole('button', { name: /Podfan/ }).click();
    await expect(dialog.getByText(/can spend up to 10,000 sat per month/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Disconnect', exact: true }).click();
    await expect(app.page.getByText('Podfan disconnected')).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Podfan/ })).toHaveCount(0);
  });

  test('a connection link made by the wallet', { tag: '@cap:wallet.connections' }, async ({ app }) => {
    await app.openMain();
    const dialog = await openConnectedApps(app);
    await dialog.getByRole('button', { name: 'Create a Connection Link' }).click();
    await app.page.getByLabel('App name').fill('Zap Clock');
    await app.page.getByRole('button', { name: 'Continue' }).last().click();
    await expect(app.page.getByText(/Anyone with this link can use the connection/)).toBeVisible();
    await app.page.keyboard.press('Escape');
    await expect(dialog.getByRole('button', { name: /Zap Clock/ })).toBeVisible();
  });

  test('requests of a connected app, approved and answered elsewhere', { tag: '@cap:wallet.connections' }, async ({
    app,
  }) => {
    await app.openMain();
    await app.runEvent('walletAppRequest');
    await app.page.getByText('Ledger Lane requests a transaction. Tap to review.').first().click();
    const dialog = app.page.locator('dialog[open]').first();
    await expect(dialog.getByText('Confirm transaction')).toBeVisible();
    await expect(dialog.getByText('Call Contract · 2.5 tUSD')).toBeVisible();
    await expect(dialog.getByText('Estimated network fee: 0.03 tUSD')).toBeVisible();
    await dialog.getByRole('button', { name: 'Confirm' }).click();
    await expect(dialog).toHaveCount(0);

    await app.openChat('Helper');
    await expect(app.page.getByText('Ledger Lane\'s transaction request processed').last()).toBeVisible();

    await app.runEvent('walletAppSignature');
    const list = await openConnectedApps(app);
    await list.getByRole('button', { name: /Ledger Lane.*Wallet request/ }).click();
    await list.getByRole('button', { name: 'Unlock to view request' }).click();
    await expect(list.getByText(/Nonce: 7f3a91c2/)).toBeVisible();
    await app.runEvent('walletAppAnswer');
    await expect(list.getByText('This request is no longer available.')).toBeVisible();
    await expect(list.getByRole('button', { name: 'Sign Data' })).toHaveCount(0);
  });

  test('a card with stickers on a profile', { tag: '@cap:wallet.profileCard' }, async ({ app }) => {
    await app.openMain();
    const profile = await openAlexProfile(app);
    await profile.getByRole('button', { name: /Balance/ }).click();
    const card = app.page.getByRole('dialog');
    await expect(card).toContainText('TCN');
    await expect(card.getByRole('button', { name: 'Send Money' })).toBeVisible();
  });

  test('the balance on a profile', { tag: '@cap:wallet.profileBalance' }, async ({ app }) => {
    await app.openMain();
    const profile = await openAlexProfile(app);
    await expect(profile.getByText('Balance:')).toBeVisible();
  });

  test('buying an asset', { tag: '@cap:wallet.topUp' }, async ({ app }) => {
    await app.openMain();
    const dialog = await openWallet(app);
    await dialog.getByRole('button', { name: 'Add Funds' }).click();
    await dialog.getByRole('group', { name: 'Choose what to receive.' }).getByText('Test Coin').click();
    await expect(dialog.getByRole('button', { name: 'Buy with cash or crypto' })).toBeVisible();
  });

  test('staking and taking it back', { tag: '@cap:wallet.staking' }, async ({ app }) => {
    await app.openMain();
    const dialog = await openWallet(app);
    await dialog.getByRole('button', { name: /2 TCN staked/ }).click();
    await expect(dialog.getByText('Your Stake')).toBeVisible();
    await dialog.getByRole('button', { name: 'Unstake', exact: true }).click();
    await dialog.getByRole('textbox', { name: 'Amount' }).fill('0.5');
    await dialog.getByRole('button', { name: 'Unstake 0.5 TCN' }).click();
    await expect(dialog.getByRole('button', { name: /1.5 TCN staked/ })).toBeVisible();
  });

  test('a comment for the recipient only', { tag: '@cap:wallet.privateMemos' }, async ({ app }) => {
    await app.openMain();
    const dialog = await openWallet(app);
    await fillRecipient(dialog, DOMAIN_HANDLE);
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await fillPayment(dialog, '0.1', 'Thanks');
    await expect(dialog.getByText('Visible only to you and the recipient.')).toBeVisible();
  });
});

test.describe('checkout', () => {
  runOnlyIn('desktop-light', 'mobile-dark');

  test('a plan paid with the credits balance', { tag: '@cap:payments' }, async ({ app }) => {
    await app.openMain();
    const subscribe = await openPlans(app);
    await subscribe.click();
    const dialog = app.page.locator('dialog[open]').last();
    await expect(dialog.getByText('Pay by card')).toBeVisible();
    await expect(dialog.getByText('Pay with Lightning from any wallet')).toBeVisible();
    // The yearly plan, chosen by default, costs more credits than the fixture balance holds
    await dialog.getByText('Pay with Credits').click();
    await expect(dialog.getByText('Not enough funds.')).toBeVisible();
    await dialog.getByText('Pay with Test Dollar').click();
    // The screen that welcomes to the plan opens above the checkout
    await expect(app.page.getByRole('dialog', { name: 'Checkout' }).getByText('Payment complete')).toBeVisible();
  });

  test('gifts from the backend catalog', { tag: ['@cap:gifts', '@cap:payments'] }, async ({ app }) => {
    test.skip(test.info().project.name !== 'desktop-light', 'The header menu is driven on desktop');
    await app.openMain();
    await app.openChat('Alex Morgan');
    await app.page.locator('.MiddleHeader').getByRole('button', { name: 'More options' }).click();
    await clickMenuItem(app.page.getByRole('menuitem', { name: 'Send a Gift' }));
    // The catalog's gifts are priced in credits; the plans can be given too
    await expect(app.page.getByRole('button', { name: /1 month Premium/ })).toBeVisible();
    await app.page.getByRole('button', { name: /50$/ }).first().click();
    await app.page.getByRole('button', { name: /^Send/ }).last().click();
    const checkout = app.page.locator('dialog[open]', { hasText: 'Checkout' });
    await checkout.getByText('Pay with Credits').click();
    await expect(checkout.getByText('Payment complete')).toBeVisible();
  });
});

test.describe('money capabilities off', () => {
  runOnlyIn('desktop-light');

  test('wallet', { tag: '@cap-off:wallet' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['wallet'] });
    await app.openMainMenu();
    await expect(app.page.getByRole('menuitem', { name: 'Settings' })).toBeVisible();
    await expect(app.page.getByRole('menuitem', { name: 'Money' })).toHaveCount(0);
    await clickMenuItem(app.page.getByRole('menuitem', { name: 'Settings' }));
    await expect(app.page.locator('#Settings')).toBeVisible();
    await expect(app.page.locator(`#Settings ${ROW}`, { hasText: 'Money' })).toHaveCount(0);
  });

  test('payments', { tag: '@cap-off:payments' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['payments'] });
    const subscribe = await openPlans(app);
    await subscribe.click();
    await app.page.waitForTimeout(CHECKOUT_WAIT_MS);
    await expect(app.page.getByText('Pay by card')).toHaveCount(0);
  });

  test('gifts', { tag: '@cap-off:gifts' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['gifts'] });
    await app.openChat('Alex Morgan');
    await app.page.locator('.MiddleHeader').getByRole('button', { name: 'More options' }).click();
    await expect(app.page.getByRole('menuitem').first()).toBeVisible();
    await expect(app.page.getByRole('menuitem', { name: 'Send a Gift' })).toHaveCount(0);
  });
});

test.describe('wallet parts off', () => {
  runOnlyIn('desktop-light');

  test('staking', { tag: '@cap-off:wallet.staking' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['wallet.staking'] });
    const dialog = await openWallet(app);
    await expect(dialog.getByRole('button', { name: /Test Coin/ })).toBeVisible();
    await app.page.waitForTimeout(CLOSE_WAIT_MS);
    await expect(dialog.getByText(/TCN staked/)).toHaveCount(0);
  });

  test('keys the backend holds', {
    tag: ['@cap-off:wallet.hasRecoveryPhrase', '@cap-off:wallet.backup', '@cap-off:wallet.multiWallet'],
  }, async ({ app }) => {
    await app.openMain('', {
      disabledCapabilities: ['wallet.hasRecoveryPhrase', 'wallet.backup', 'wallet.multiWallet'],
    });
    const dialog = await openWalletSettings(app);
    await expect(dialog.getByText('Show Secret Phrase')).toHaveCount(0);
    await expect(dialog.getByText('Disable Backup')).toHaveCount(0);
    await expect(dialog.getByText('Delete Wallet')).toHaveCount(0);
    await expect(dialog.getByText('Previous wallets')).toHaveCount(0);
  });

  test('a backup without new keys', { tag: '@cap-off:wallet.keyRotation' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['wallet.keyRotation'] });
    const dialog = await openWalletSettings(app);
    await dialog.getByRole('button', { name: 'Disable Backup' }).click();
    await expect(dialog.getByText('Disable Backup?')).toBeVisible();
    await expect(dialog.getByText('Update Secret Phrase')).toHaveCount(0);
  });

  test('collectibles', { tag: '@cap-off:wallet.collectibles' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['wallet.collectibles'] });
    const dialog = await openWallet(app);
    await expect(dialog.getByText('Incoming transfer').first()).toBeVisible();
    await expect(dialog.getByText('Collectibles', { exact: true })).toHaveCount(0);
  });

  test('connected apps', { tag: '@cap-off:wallet.connections' }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['wallet.connections'] });
    const dialog = await openWalletSettings(app);
    await expect(dialog.getByRole('button', { name: 'Connected Apps' })).toHaveCount(0);
    await app.runEvent('walletAppRequest');
    await expect(app.page.getByText(/requests a transaction/)).toHaveCount(0);
  });

  test('the profile card and balance', {
    tag: ['@cap-off:wallet.profileCard', '@cap-off:wallet.profileBalance'],
  }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['wallet.profileCard', 'wallet.profileBalance'] });
    const profile = await openAlexProfile(app);
    await expect(profile.getByText('Balance:')).toHaveCount(0);
    await app.page.locator('#RightColumn').getByRole('button', { name: 'Close' }).first().click();
    const dialog = await openFirstCollectible(app);
    await expect(dialog.getByRole('button', { name: 'Transfer' }).last()).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Add to Card' })).toHaveCount(0);
  });

  test('top-ups and private comments', {
    tag: ['@cap-off:wallet.topUp', '@cap-off:wallet.privateMemos'],
  }, async ({ app }) => {
    await app.openMain('', { disabledCapabilities: ['wallet.topUp', 'wallet.privateMemos'] });
    const dialog = await openWallet(app);
    await fillRecipient(dialog, DOMAIN_HANDLE);
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await fillPayment(dialog, '0.1', 'Thanks');
    await expect(dialog.getByText('Visible only to you and the recipient.')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Back', exact: true }).last().click();
    await dialog.getByRole('button', { name: 'Back', exact: true }).last().click();
    await dialog.getByRole('button', { name: 'Add Funds' }).click();
    await dialog.getByRole('group', { name: 'Choose what to receive.' }).getByText('Test Coin').click();
    await expect(dialog.getByText('Click to copy address')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Buy with cash or crypto' })).toHaveCount(0);
  });
});
