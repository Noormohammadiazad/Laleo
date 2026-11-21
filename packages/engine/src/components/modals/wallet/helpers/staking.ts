import type { ApiWalletError, ApiWalletStakingInfo, ApiWalletTransaction } from '../../../../api/types';
import type { TabState } from '../../../../global/types';

import { getBigIntMax } from '../../../../util/numbers';
import { formatPercent } from '../../../../util/text/textFormat';

// The rate is a float share, so the amount is multiplied by its millionths
const RATE_SCALE = 1_000_000;
const PERMILLE_SCALE = 1000;
const PERMILLE_IN_PERCENT = 10;
// The passcode and password screens show these themselves, and take the next try
const CREDENTIAL_ERRORS = new Set<ApiWalletError>([
  'PASSCODE_INVALID', 'PASSCODE_LOCKED', 'PASSWORD_INVALID', 'PASSWORD_MISSING',
]);

export function getMaxStake({ stakeReserve }: ApiWalletStakingInfo, balance: bigint) {
  return getBigIntMax(balance - stakeReserve, 0n);
}

// What `value` earns in a year. Whole units of the asset once there is at least one of them, as an estimate has no use
// for more.
export function getYearlyReward({ apr, asset }: ApiWalletStakingInfo, value: bigint) {
  const unit = 10n ** BigInt(asset.decimals);
  const reward = (value * BigInt(Math.round(apr * RATE_SCALE))) / BigInt(RATE_SCALE);

  return reward < unit ? reward : ((reward + unit / 2n) / unit) * unit;
}

// One decimal at most, e.g. `4.2%` for 0.042
export function formatStakingRate(rate: number) {
  return formatPercent(Math.round(rate * PERMILLE_SCALE) / PERMILLE_IN_PERCENT);
}

// The position while an amount in it waits for the close of the round
export function getPendingStake(staking?: ApiWalletStakingInfo) {
  return staking && staking.pending > 0n ? staking : undefined;
}

// A request to stake or unstake waits while the last one is on its way (`updating`), and while another transfer is on
// its way, which the balance does not count yet
export function getStakingBlock(transactions: ApiWalletTransaction[] | undefined) {
  const pending = transactions?.filter(({ isPending }) => isPending);
  if (!pending?.length) return undefined;

  return pending.some(({ peer }) => peer.type === 'staking') ? 'updating' : 'transferPending';
}

// A refusal of the request itself, which the form shows under the amount
export function getStakingFormError(walletStaking?: TabState['walletStaking']) {
  const error = walletStaking?.status === 'error' ? walletStaking.error : undefined;

  return error && !CREDENTIAL_ERRORS.has(error) ? error : undefined;
}

// The pool tells an amount too small only when it is asked
export function getIsStakingAmountRefused(error?: ApiWalletError) {
  return error === 'INVALID_AMOUNT';
}

// The pending amount holds both the payouts of withdrawal requests and the deposits made near the end of a round, and
// the pool does not tell them apart. A deposit told as a withdrawal promises funds that never arrive, while a
// withdrawal told neutrally only says less, so it counts as a withdrawal only on evidence: the newest staking operation
// that can add to the amount is a withdrawal request, and no deposit falls within the round. Failed operations add
// nothing, and `transactions`, local rows included, go newest first.
export function getIsPendingStakeWithdrawal(
  transactions: ApiWalletTransaction[] | undefined, { roundClosesAt, roundDuration }: ApiWalletStakingInfo,
) {
  const operations = transactions?.flatMap(({ peer, timestamp, isFailed }) => (
    peer.type === 'staking' && !isFailed ? [{ action: peer.action, timestamp }] : []
  )) ?? [];

  // A paid withdrawal from the close on is the payout itself, while a deposit or a request adds whatever its date
  const newest = operations.find(({ action, timestamp }) => action !== 'withdraw' || timestamp < roundClosesAt);
  if (newest?.action !== 'withdrawPending') return false;

  // The length of a round is an estimate, and a window too long only keeps the wording neutral
  const roundStartedAt = roundClosesAt - roundDuration;

  return !operations.some(({ action, timestamp }) => action === 'deposit' && timestamp >= roundStartedAt);
}

// A withdrawal request waits for its payout while the position has an amount pending. Requests
// from earlier rounds have been paid, and the round length is an estimate.
export function getIsStakingPayoutAwaited(
  { peer, timestamp, isPending, isFailed }: ApiWalletTransaction, pendingStake?: ApiWalletStakingInfo,
) {
  return pendingStake !== undefined && !isPending && !isFailed
    && peer.type === 'staking' && peer.action === 'withdrawPending'
    && timestamp >= pendingStake.roundClosesAt - pendingStake.roundDuration;
}
