# @laleo/adapter-memory

A deterministic, seeded in-memory backend that implements every port of `@laleo/protocol`: about two hundred chats with Persian, Arabic and English history, a 5,000-message conversation, generated media, stories, calls, tiers, credits, gifts, checkouts and a wallet with several assets, collectibles, connected apps and key management. It drives demos, the end-to-end tests and their goldens, and passes the protocol's conformance suite.

```ts
import { createMemoryAdapter } from '@laleo/adapter-memory';

const adapter = createMemoryAdapter({
  epoch: 1_800_000_000, // the instant the world's history is written against
  disabledCapabilities: ['stories', 'wallet.backup'], // leaves capabilities, ports or parts of the wallet out
  ordering: 'timestamp', // gives messages opaque ids, like backends without per-chat sequence numbers
  // Adds a tour channel, and people answer what a visitor writes
  demo: { appName: 'Harbor', appLinkPrefix: 'harbor://', sourceUrl: 'https://example.org/harbor' },
});
```

`runEvent` plays scripted live updates (typing, incoming and late messages, incoming calls and payments, requests of connected apps, settled checkouts; `src/script.ts` lists them), and `MEMORY_AUTH_CODE`, `MEMORY_AUTH_PASSWORD` and `MEMORY_PHONE_NUMBERS` drive its sign-in flows. None of them is a real credential.

License: GPL-3.0-only.
