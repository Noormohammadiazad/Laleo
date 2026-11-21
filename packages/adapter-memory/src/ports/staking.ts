// SPDX-License-Identifier: GPL-3.0-only

import type { StakingPosition, WalletStakingPort, WalletTransaction } from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';

import { emit, getNow } from '../state';
import { ASSET_SPECS, WALLET_ASSETS } from '../world/money';
import { INITIAL_STAKE, INSTANT_LIQUIDITY, STAKING_RULES } from '../world/staking';
import {
  addToBalance, getHistory, getMoney, nextId, recordTransaction, respond, takeFromBalance,
} from './money';

export type StakingState = {
  staked: bigint;
  // What the pool can still pay out before the round ends
  liquidity: bigint;
  pending: bigint;
  roundEndsAt: number;
};

type StakingAction = NonNullable<NonNullable<WalletTransaction['counterparty']>['stakingAction']>;

// A pool for the coin with rounds: it returns what it holds at once, and the rest when the round ends
export function createStakingPort(state: MemoryState): WalletStakingPort {
  return {
    position: () => respond(() => buildPosition(state)),

    stake({ amount, isAll }) {
      return respond(() => {
        const pool = getPool(state);
        const available = getMoney(state).balances.get('coin')! - STAKING_RULES.stakeReserve;
        const value = isAll ? available : amount;
        assertAmount(value, STAKING_RULES.minStake, available);

        takeFromBalance(state, 'coin', value + ASSET_SPECS.coin.fee!);
        pool.staked += value;
        return record(state, 'deposit', value);
      });
    },

    unstake({ amount, isAll }) {
      return respond(() => {
        const pool = getPool(state);
        const value = isAll ? pool.staked : amount;
        assertAmount(value, isAll ? 1n : STAKING_RULES.minUnstake, pool.staked);

        const instant = value < pool.liquidity ? value : pool.liquidity;
        pool.staked -= value;
        pool.liquidity -= instant;
        pool.pending += value - instant;
        takeFromBalance(state, 'coin', ASSET_SPECS.coin.fee!);
        if (instant) addToBalance(state, 'coin', instant);

        return instant ? record(state, 'withdrawal', instant) : record(state, 'withdrawalRequest', 0n);
      });
    },
  };
}

// The round ends: the pool pays the delayed withdrawals and the rewards
export function endStakingRound(state: MemoryState) {
  const pool = getPool(state);
  const { pending } = pool;
  pool.staked += pool.staked / STAKING_RULES.rewardDivisor;
  pool.pending = 0n;
  pool.liquidity = INSTANT_LIQUIDITY;
  pool.roundEndsAt = getNow() + STAKING_RULES.roundDuration;
  if (pending) {
    addToBalance(state, 'coin', pending);
    record(state, 'withdrawal', pending);
  } else {
    emit(state, { type: 'wallet.staking' });
  }
}

function getPool(state: MemoryState) {
  state.staking ||= {
    staked: INITIAL_STAKE, liquidity: INSTANT_LIQUIDITY, pending: 0n, roundEndsAt: getNow() + STAKING_RULES.roundLeft,
  };
  return state.staking;
}

function buildPosition(state: MemoryState): StakingPosition {
  const {
    staked, liquidity, pending, roundEndsAt,
  } = getPool(state);
  return {
    asset: WALLET_ASSETS.coin,
    staked,
    available: staked < liquidity ? staked : liquidity,
    pending,
    yearlyRate: STAKING_RULES.yearlyRate,
    round: { endsAt: roundEndsAt, duration: STAKING_RULES.roundDuration },
    minStake: STAKING_RULES.minStake,
    minUnstake: STAKING_RULES.minUnstake,
    stakeReserve: STAKING_RULES.stakeReserve,
    unstakeReserve: ASSET_SPECS.coin.fee,
  };
}

function assertAmount(value: bigint, min: bigint, max: bigint) {
  if (value >= min && value <= max) return;

  throw new ProtocolError({ code: 'INVALID', message: 'The pool refuses this amount', field: 'amount' });
}

function record(state: MemoryState, stakingAction: StakingAction, amount: bigint) {
  recordTransaction(state, {
    id: `tx-${nextId(state)}`,
    asset: WALLET_ASSETS.coin,
    rail: 'address',
    isIncoming: stakingAction === 'withdrawal' ? true : undefined,
    amount,
    fee: stakingAction === 'withdrawal' ? undefined : ASSET_SPECS.coin.fee,
    date: getNow(),
    status: 'completed',
    counterparty: { kind: 'staking', stakingAction },
  }, 'coin');
  emit(state, { type: 'wallet.staking' });
  return getHistory(state)[0];
}
