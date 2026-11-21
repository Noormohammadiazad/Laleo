// SPDX-License-Identifier: GPL-3.0-only

import { getGlobal, getPromiseActions } from '../../../../global';

import type { ApiPaymentRequest } from '../../../../api/types';

import { COLLECTIBLE_REQUEST_KEY } from '../../../../global/helpers/wallet';
import { selectTabState, selectWalletBalances } from '../../../../global/selectors';

// Asks every time: the user may have replaced their wallet since the last answer. `false` means the user cannot be paid
// in this asset, and `undefined` means there was no answer. Without `assetId` it asks where the user takes collectibles.
export async function loadUserRequest(userId: string, assetId?: string) {
  await getPromiseActions().loadWalletUserRequest({ userId, assetId });

  const answers = selectTabState(getGlobal()).walletUserRequests;

  return answers?.userId === userId ? answers.requests[assetId ?? COLLECTIBLE_REQUEST_KEY] : undefined;
}

// The first asset of the wallet that the user takes; assets the wallet has funds in come first
export async function findUserRequest(userId: string): Promise<ApiPaymentRequest | false | undefined> {
  const balances = selectWalletBalances(getGlobal());
  if (!balances) return undefined;

  let answer: ApiPaymentRequest | false | undefined;
  for (const { asset } of [...balances].sort((a, b) => Number(b.available > 0n) - Number(a.available > 0n))) {
    answer = await loadUserRequest(userId, asset.id);
    if (answer) break;
  }

  return answer;
}
