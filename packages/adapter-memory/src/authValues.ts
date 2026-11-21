// SPDX-License-Identifier: GPL-3.0-only

// Test values for the memory adapter's sign-in flows, shared with the end-to-end tests. None is a real credential.
export const MEMORY_AUTH_CODE = '22222';
export const MEMORY_AUTH_PASSWORD = 'laleo-demo';
export const MEMORY_AUTH_PASSWORD_HINT = 'laleo-demo';

// The last digit of the phone number picks the flow
export const MEMORY_PHONE_NUMBERS = {
  direct: '+15550100',
  withPassword: '+15550101',
  withRegistration: '+15550102',
} as const;
export const PHONE_FLOW_PASSWORD_DIGIT = '1';
export const PHONE_FLOW_REGISTRATION_DIGIT = '2';
