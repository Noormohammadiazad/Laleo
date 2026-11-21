// SPDX-License-Identifier: GPL-3.0-only

const HOUR = 3600;

export const INITIAL_STAKE = 2_000_000_000_000n;
// What the pool pays out at once in every round
export const INSTANT_LIQUIDITY = 500_000_000_000n;

// Amounts are in the coin's minor units
export const STAKING_RULES = {
  yearlyRate: 0.042,
  roundDuration: 18 * HOUR,
  // Of the round under way when the world starts
  roundLeft: 7 * HOUR,
  minStake: 100_000_000_000n,
  minUnstake: 10_000_000_000n,
  stakeReserve: 100_000_000n,
  // A round pays the stake divided by it as the reward
  rewardDivisor: 11_600n,
};
