// SPDX-License-Identifier: GPL-3.0-only

import type {
  AppRequestContent, ConnectedApp, SpendingAllowance, WalletAppRequest, WalletConnection, WalletConnectionProposal,
} from '@laleo/protocol';

import type {
  ApiAppRequestContent, ApiConnectedApp, ApiSpendingAllowance, ApiWalletAppRequest, ApiWalletConnection,
  ApiWalletConnectionProposal,
} from '../../api/types';
import type { NormalizeContext } from './context';

import { buildApiAmount } from './money';
import { buildApiImageDocument } from './wallet';

const APP_ICON_SIZE = 'm';

export function buildApiWalletConnection(
  context: NormalizeContext, { id, app, allowance }: WalletConnection,
): ApiWalletConnection {
  return { id, app: buildApiConnectedApp(context, app), allowance: allowance && buildApiAllowance(allowance) };
}

export function buildApiWalletConnectionProposal(
  context: NormalizeContext, {
    id, app, allowance, isSignInRequested,
  }: WalletConnectionProposal,
): ApiWalletConnectionProposal {
  return {
    id,
    app: buildApiConnectedApp(context, app),
    allowance: allowance && buildApiAllowance(allowance),
    isSignInRequested,
  };
}

export function buildApiWalletAppRequest(
  context: NormalizeContext, {
    id, connectionId, app, expiresAt, content,
  }: WalletAppRequest,
): ApiWalletAppRequest {
  return {
    id,
    connectionId,
    app: buildApiConnectedApp(context, app),
    expiresAt,
    content: content && buildApiAppRequestContent(content),
  };
}

function buildApiConnectedApp(context: NormalizeContext, { name, url, icon }: ConnectedApp): ApiConnectedApp {
  return { name, url, icon: icon && buildApiImageDocument(context, icon.ref, APP_ICON_SIZE) };
}

function buildApiAllowance({ amount, period }: SpendingAllowance): ApiSpendingAllowance {
  return { amount: buildApiAmount(amount), period };
}

function buildApiAppRequestContent(content: AppRequestContent): ApiAppRequestContent {
  if (content.type !== 'payment') return content;

  const { payments, fee, simulation } = content;
  return {
    ...content,
    payments: payments.map((payment) => ({ ...payment, amount: buildApiAmount(payment.amount) })),
    fee: fee && buildApiAmount(fee),
    simulation: simulation && {
      status: simulation.status,
      effects: simulation.effects.map((effect) => ({
        ...effect, amount: effect.amount && buildApiAmount(effect.amount),
      })),
    },
  };
}
