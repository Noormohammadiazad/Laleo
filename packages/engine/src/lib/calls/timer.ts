// SPDX-License-Identifier: GPL-3.0-only

// Runs a callback after a delay and returns a function that cancels it
export type SignalingTimer = (callback: NoneToVoidFunction, delayMs: number) => NoneToVoidFunction;
