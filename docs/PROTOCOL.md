# The adapter protocol

An adapter connects Laleo to a backend. It is an object that implements `LaleoAdapter` of `@laleo/protocol` and runs in a worker of the page, next to the engine's runtime. [PROTOCOL_REFERENCE.md](PROTOCOL_REFERENCE.md) has every type with its comments; this page says how they fit together.

## The smallest adapter

An adapter has a manifest, `start` and `stop`, and six ports: `auth`, `account`, `peers`, `chats`, `messages` and `media`. The manifest declares everything else, and a feature the manifest leaves out has no buttons, settings or screens.

```ts
import type { LaleoAdapter } from '@laleo/protocol';
import { PROTOCOL_VERSION } from '@laleo/protocol';
import { serveRuntime } from 'laleo/runtime';

function createAdapter(): LaleoAdapter {
  return {
    manifest: {
      protocol: 'my-backend',
      protocolVersion: PROTOCOL_VERSION,
      ordering: 'timestamp',
      capabilities: {
        auth: { methods: ['phone'] },
        messaging: { maxLength: 4096 },
      },
      links: { webPrefix: 'https://example.chat/' },
      handles: { pattern: '[a-z][a-z0-9_]*', minLength: 3, maxLength: 32 },
    },
    // …`start`, `stop` and the ports
  };
}

serveRuntime(createAdapter);
```

Two adapters to read: [`@laleo/adapter-memory`](../packages/adapter-memory) implements every port without a network, and [`@laleo/adapter-websocket`](../packages/adapter-websocket) implements the common ones over one, with reconnects and streamed files.

## Rules that hold for every port

- **Identity.** A peer is `{ kind, id }` with the backend's own id, and a message is a peer and an id. The engine maps them to ids of its own and never shows those to the adapter. A `MediaRef` is any string the adapter can turn back into a file.
- **Order.** `sequence` is for integer ids that grow with time, `timestamp` for ids of any form with dates, `timeline` for backends whose history pages are the order. With the last two, a message that arrives late takes its place in the history.
- **Results and updates.** A call resolves with what the caller needs. A change also arrives as an update through `AdapterContext.emit`, for the user's own actions too. Updates emitted in one task are shown together.
- **Sending.** A `SendRequest` has a `clientId`. The engine shows the message at once, and the resolved message or the `message.new` update with this `clientId` replaces it, whichever comes first. A backend that receives a `clientId` twice keeps one message.
- **Errors.** A call rejects with `ProtocolError`. Its `code` chooses the text the user reads, `field` the input that was wrong and `retryAfter` the wait.
- **Money.** An amount is a `bigint` of minor units with an `AssetDescriptor`. The adapter parses addresses, invoices, tokens and names, quotes fees and signs.
- **Files.** `media` reads a range when the engine asks for one, so that audio and video play before they are complete.
- **Restarts.** One tab owns the worker. When it closes, another tab starts a new worker, so `start` restores everything from `session` and `storage`. An adapter that was away for longer than its backend keeps updates emits `resync`.

## Capabilities

A family of screens belongs to a key of `manifest.capabilities` and to the port of the same name: with one, the other is required. Parts of a family belong to members of the port. `CAPABILITY_PORTS` and `CAPABILITY_MEMBERS` hold both lists, and `findManifestMismatches` compares an adapter with its manifest.

| Family | Keys |
| --- | --- |
| Sign-in and account | `auth`, `sessions` (`termination`, `lifetime`, `options`), `webSessions`, `accountPassword` (`recoveryEmail`), `accountDeletion`, `profile` (`birthday`, `channel`, `music`, `handleOrder`), `emojiStatus`, `privacy` (`autoArchive`, `readTime`), `blocking`, `notifications` (`contactJoined`) |
| Messages | `messaging` (`edits`, `deletion` with `memberHistory`, `forwards`, `pins`, `drafts`, `scheduled`, `readReceipts`, `links`, `linkPreviews`, `dates`, `autoDelete`, `sendAs`, `noForwards`), `reactions` (`moderation`), `polls`, `todos`, `typing`, `presence`, `search` (`global`, `publicPosts`), `reporting` |
| Chats | `selfChat`, `groups`, `channels`, `management` (`invites`, `memberTitles`), `topics`, `comments` (`linking`), `chatList` (`pins`, `archive`, `mutes`, `unreadMarks`), `folders` (`edits`, `tags`), `contacts` (`edits`, `closeFriends`, `notes`), `recommendations` |
| Media | `stickers` (`search`, `customEmoji`), `gifs` (`search`), `stories` (`posting`, `kept`, `weather`, `stealth`), `wallpapers` (`uploads`) |
| Calls | `calls`, `groupCalls` |
| Bots | `bots` (`inline`, `signIn`), `miniApps` (`attachments`), `widgets` |
| Reading and writing | `articles`, `translation` (`chatSwitch`), `summaries`, `transcription`, `assistant` (`tones`, `chatStyles`), `feed` (`recommended`, `interests`, `feedOnly`) |
| Organizations | `business`, `statistics` |
| Money | `tiers`, `credits`, `gifts` (`acceptance`), `payments`, `wallet` with the parts of `WalletCapability` |

`tiers.features` names what the plans unlock; everything else is free for everyone. Without `tiers`, nothing is locked. `limits` holds the numbers the interface checks before it asks the backend, each either one number or one for every tier.

### Reserved

The interface keeps these surfaces of Web A, and no capability turns them on yet: suggested posts, message effects, photos and birthdays of contacts, a main tab on the profile, folder links, push notifications, paid messages, the list of passkeys, boosts and giveaways, channel earnings, story albums, creating bots, bot previews and inviting people to a bot, payouts of earned credits, speech to text on the device, binding an account to a device or a phone number, rules for joining a discussion group, saved messages sorted by chat and by tag, and everything about collectible gifts beyond showing and sending them: upgrades, the market, offers, auctions, crafting and collections. Adding one is a minor version.

## Test an adapter

`runConformance` of `@laleo/protocol/testkit` drives an adapter through sign-in, lists, history, sending, files, shutdown and every family it declares, and returns one result for each check:

```ts
import { runConformance } from '@laleo/protocol/testkit';

const results = await runConformance({ createAdapter, signIn });
const failures = results.filter(({ error }) => error);
```

`packages/adapter-memory/src/conformance.test.ts` and `packages/adapter-websocket/src/conformance.test.ts` show it at work.

## Versions

`PROTOCOL_VERSION` follows [semantic versioning](https://semver.org), and all packages of a release have the same version.

- **Compatibility.** Only a major version breaks adapters. The runtime refuses an adapter whose `protocolVersion` has another major version (`isCompatibleProtocolVersion`), so a mismatch shows at the start and not as a missing message later. A minor version may add optional members, capabilities, updates the adapter may send, and codes it may use.
- **What breaks:** a new required member, a narrower argument or a wider result that the engine relies on, a new meaning of an old field, or a check of the conformance suite that a correct adapter of the same major version fails.
- **Deprecation.** Something that goes away is first marked `@deprecated`, with what replaces it, for at least one minor version.

The types are the contract. The conformance suite explains them, and where the two differ, that is a bug to report.
