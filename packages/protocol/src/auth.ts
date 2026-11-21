// SPDX-License-Identifier: GPL-3.0-only

export type AuthMethod = 'phone' | 'qr' | 'passkey';

export type CodeChannel = 'sms' | 'app' | 'call' | 'email';

// The WebAuthn request options in their JSON form (`PublicKeyCredentialRequestOptionsJSON`, base64url strings); the
// ceremony itself runs on the main thread
export type PasskeyRequestOptions = {
  challenge: string;
  rpId?: string;
  timeout?: number;
  userVerification?: 'required' | 'preferred' | 'discouraged';
  allowCredentials?: {
    id: string;
    type: 'public-key';
    transports?: ('ble' | 'hybrid' | 'internal' | 'nfc' | 'usb')[];
  }[];
};

// What the sign-in screens ask for next
export type AuthStep =
  | { kind: 'phone' }
  | { kind: 'code'; channel: CodeChannel; length?: number; resendAfter?: number }
  | { kind: 'password'; hint?: string }
  | { kind: 'registration' }
  // `payload` is any string; the engine renders it as the QR code
  | { kind: 'qr'; payload: string; expiresAt: number };

export type RegistrationProfile = {
  firstName: string;
  lastName?: string;
};

// Every call resolves once the adapter has taken the input. The outcome arrives as an `auth` update: the next step,
// `ready`, or the same step again with an `error`. Password hashing and proofs are the adapter's concern.
//
// `start('passkey')` asks for a passkey offer, which arrives as `passkey` on an `auth` update while the current step
// stays: the first screen shows it next to its own method.
export interface AuthPort {
  start(method: AuthMethod): Promise<void>;
  submitPhone(phone: string): Promise<void>;
  submitCode(code: string): Promise<void>;
  submitPassword(password: string): Promise<void>;
  submitRegistration(profile: RegistrationProfile): Promise<void>;
  // The WebAuthn assertion in its JSON form
  submitPasskey?(credential: object): Promise<void>;
  logOut(): Promise<void>;
}
