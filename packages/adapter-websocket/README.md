# @laleo/adapter-websocket

A [Laleo](https://www.npmjs.com/package/laleo) adapter that talks to a server over one WebSocket, and loads files over HTTP. A small Node server comes with it. Use the pair to see Laleo work over a network, or as the start of a backend of your own.

```sh
npm install laleo @laleo/adapter-websocket
npx laleo-server
```

```js
// The worker of your app
import { createWebSocketAdapter } from '@laleo/adapter-websocket';
import { serveRuntime } from 'laleo/runtime';

serveRuntime(() => createWebSocketAdapter({ url: 'http://127.0.0.1:8090/' }));
```

Sign in with any phone number. The server prints the code. Two browsers with two numbers meet in the Lobby group, or find each other by name.

It covers sign-in by phone with registration, direct chats, groups, a chat with yourself, text, photos, videos, files and voice messages, replies, edits, deletion, reactions, read marks, presence, typing, search, contacts and sessions. The manifest leaves out the rest, and so does the interface.

## The server

`laleo-server [--port 8090] [--host 127.0.0.1]`, or from code:

```js
import { startLaleoServer } from '@laleo/adapter-websocket/server';

const server = await startLaleoServer({
  port: 8090,
  groups: [{ id: 'lobby', title: 'Lobby' }],
  deliverCode: (phone, code) => sendText(phone, `Your code is ${code}`),
});
```

It has no dependencies, and **keeps everything in memory**: accounts, messages and files are gone when it stops. It has no TLS and no limits on how much a user stores. Run it for development and demos, not for people.

## The wire

The entities are those of [`@laleo/protocol`](https://www.npmjs.com/package/@laleo/protocol), as the signed-in user sees them. `src/wire.ts` has the types.

- **Socket:** `<url>/socket` with the subprotocol `laleo.v1`, and JSON in text frames. A request is `{ id, method, args }`, where `method` is a port and a member, such as `messages.send`. The answer is `{ id, result }` or `{ id, error }`.
- **Session:** the first request is `hello`, with the token of the last sign-in and the number of the last event seen.
- **Events:** `{ seq, updates }`, numbered for each user. After a reconnect, `hello` returns the missed ones, or says that too many are gone, and the adapter asks the engine to load again. Typing and presence have no number, because they do not matter later.
- **Requests** without an answer are sent again after a reconnect. The server knows a message it already has by its `clientId`.
- **Files:** `<url>/media/…` with the token in the `Authorization` header. Uploads come in parts. Downloads answer `Range` requests, so that a video starts before it has loaded. A file is open to the people of the conversations it was sent to.

License: GPL-3.0-only.
