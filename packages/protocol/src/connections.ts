// SPDX-License-Identifier: GPL-3.0-only

import type { Amount } from './assets';
import type { PhotoMedia } from './media';
import type { WalletCredentials } from './wallet';

// Apps, sites and services that use the wallet over a connection protocol, such as Nostr Wallet Connect, WalletConnect
// or TON Connect. The adapter speaks the protocol: it reads the links, keeps the sessions and their keys, decrypts the
// requests, and signs and sends the answers. The engine shows who asks for what, and returns the user's answer.

// The `connections` part of the `wallet` capability
export type WalletConnectionsCapability = {
  // Schemes of the links apps connect with, without the colon, such as `nostr+walletauth`, `wc` or `tc`. Links with
  // them open the wallet, which gives the whole link to `open`.
  uriSchemes?: string[];
  // `issue`: the wallet itself makes links to paste into an app
  canIssue?: true;
};

export type ConnectedApp = {
  name?: string;
  // Where the app lives, as far as the adapter could verify it. The engine shows its host.
  url?: string;
  icon?: PhotoMedia;
};

// What an app may spend without asking. Without one, every payment waits for the user.
export type SpendingAllowance = {
  amount: Amount;
  // How often it starts over; an allowance without a period is spent once
  period?: 'day' | 'week' | 'month' | 'year';
};

export type WalletConnection = {
  id: string;
  app: ConnectedApp;
  allowance?: SpendingAllowance;
};

// An app that asks to be connected
export type WalletConnectionProposal = {
  id: string;
  app: ConnectedApp;
  allowance?: SpendingAllowance;
  // Approving also signs a proof that the wallet is the user's, which signs them in to the app
  isSignInRequested?: true;
};

export type AppPayment = {
  // The address or the encoded invoice
  target: string;
  amount: Amount;
  memo?: string;
  // Raw data of a contract call and of a contract to deploy, shown as text
  contractData?: string;
  deploymentData?: string;
};

// One thing a dry run of the payment does to the wallet
export type AppPaymentEffect = {
  type: 'withdrawal' | 'deposit' | 'transfer' | 'refund' | 'contractCall' | 'contractDeployment' | 'collectible'
    | 'token' | 'other';
  amount?: Amount;
  target?: string;
};

export type AppRequestContent =
  | {
    type: 'payment';
    // At least one; several are paid together or not at all
    payments: AppPayment[];
    fee?: Amount;
    // Set when the network can run the payment dry. The user can only confirm a `complete` run.
    simulation?: { status: 'complete' | 'incomplete' | 'failed'; effects: AppPaymentEffect[] };
    // The payment is signed and given to the app, which may send it later
    isOnlySigned?: true;
  }
  // `text` is shown as it is; `data` is something the user cannot read, encoded as text
  | { type: 'signature'; text?: string; data?: string }
  // The app asks for something this wallet does not do; the user can only refuse
  | { type: 'unsupported' };

// A connected app asks the user to pay or sign
export type WalletAppRequest = {
  id: string;
  connectionId: string;
  app: ConnectedApp;
  // Unix seconds
  expiresAt?: number;
  // Absent while the request is encrypted to keys the user has to unlock, see `unlockRequest`
  content?: AppRequestContent;
};

// Errors: `EXPIRED` for a link or request past its time, `NOT_FOUND` for one that was answered elsewhere, `INVALID`
// for one the adapter cannot read, and the credential errors of `WalletCredentials`.
export interface WalletConnectionsPort {
  // Newest first; closed ones are left out
  list(): Promise<WalletConnection[]>;
  // The requests that wait for an answer, oldest first
  requests(): Promise<WalletAppRequest[]>;
  // Reads a link an app connects with
  open(uri: string): Promise<WalletConnectionProposal>;
  // The connection the user approved, or `undefined` once the refusal is out
  respond(query: { proposalId: string; isApproved: boolean } & WalletCredentials): Promise<
    WalletConnection | undefined>;
  // Makes a connection and the link that opens it, to paste into an app. The link is a secret of the user.
  issue?(query: { name: string } & WalletCredentials): Promise<{ connection: WalletConnection; uri: string }>;
  unlockRequest?(query: { requestId: string } & WalletCredentials): Promise<WalletAppRequest>;
  respondToRequest(query: { requestId: string; isApproved: boolean } & WalletCredentials): Promise<void>;
  disconnect(query: { connectionId: string } & WalletCredentials): Promise<void>;
}
