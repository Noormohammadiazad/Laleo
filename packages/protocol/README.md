# @laleo/protocol

The contract between the [Laleo](https://github.com/Noormohammadiazad/Laleo) engine and a messaging backend. An adapter implements `LaleoAdapter`: a manifest of what the backend can do, the required ports (auth, account, peers, chats, messages, media) and one optional port for every other capability. It reports what the backend pushes as `ProtocolUpdate`s.

```sh
npm install @laleo/protocol
```

- `@laleo/protocol` has the types, `ProtocolError`, `PROTOCOL_VERSION` and helpers that compare an adapter with its manifest.
- `@laleo/protocol/testkit` has `runConformance`, which drives an adapter through every family it declares and reports each check.

[The guide](https://github.com/Noormohammadiazad/Laleo/blob/main/docs/PROTOCOL.md) explains identity, ordering, errors, money, capabilities and versions, and [the reference](https://github.com/Noormohammadiazad/Laleo/blob/main/docs/PROTOCOL_REFERENCE.md) lists every type.

The package has no dependencies and no DOM; it needs a worker's globals (`Blob`, `AbortSignal`).

License: GPL-3.0-only.
