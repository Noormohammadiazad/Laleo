import type { ApiPaymentRequest, ApiWalletStakingOperation } from '../../../api/types';

export enum WalletScreen {
  Main,
  Receive,
  Currency,
  Send,
  SendAmount,
  Transaction,
  Collectible,
  PhraseInfo,
  Phrase,
  EnterPhrase,
  Password,
  Passcode,
  DisableBackup,
  ReleaseKey,
  Settings,
  DeleteWallet,
  ReplaceWallet,
  PasscodeRequired,
  Intro,
  Asset,
  IssueToken,
  Connection,
  ConnectedApps,
  ConnectedApp,
  Staking,
  Stake,
  Unstake,
  StakingPending,
}

export type PasswordIntent = 'phrase' | 'send' | 'decrypt' | 'enableBackup' | 'disableBackup' | 'confirmKeyRotation'
  | 'replace' | 'removeSaved' | 'connection' | 'staking';

export type WalletTransferPayload = {
  // Absent for a collectible that moves to the own gifts
  request?: ApiPaymentRequest;
  // In minor units of the request's asset
  amount: bigint;
  comment?: string;
  shouldEncryptComment?: boolean;
  collectibleAddress?: string;
  isAnimated?: boolean;
};

export type WalletSendDraft = {
  collectibleAddress?: string;
  // What the wallet pays, read by the backend from the recipient field or given for the chosen user
  request?: ApiPaymentRequest;
  // The text of the recipient field: a user picked from the list leaves it as typed, so Back shows the same list
  recipientQuery: string;
  // The user chosen as the recipient
  recipientUserId?: string;
  amount: string;
  // The amount follows the fee, so the balance is spent whole
  isMaxAmount?: boolean;
  comment: string;
  isCommentPublic: boolean;
};

export const EMPTY_SEND_DRAFT: WalletSendDraft = {
  recipientQuery: '', amount: '', comment: '', isCommentPublic: false,
};

export type WalletStakingDraft = {
  amount: string;
  // Set by the link to stake or unstake everything, and dropped by any edit or a swap to fiat. The amount follows the
  // maximum meanwhile, so a position that grows before the submit still goes out whole.
  isAll?: boolean;
};

export const EMPTY_STAKING_DRAFT: WalletStakingDraft = { amount: '' };

export type WalletStakingPayload = {
  operation: ApiWalletStakingOperation;
  amount: bigint;
  // The whole balance or the whole position
  isAll?: boolean;
  isAnimated?: boolean;
};
