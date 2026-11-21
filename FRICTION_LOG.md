# Friction log

Open problems found while working on something else. See "Friction log" in `AGENTS.md`.

## A renumbering during startup can leave an unlisted copy of a message

With `timestamp` or `timeline` ordering, a chat is renumbered when many late messages land in one gap. Action handlers that hold a result of `callApi` across another `await` then store ids from before the renumbering: `loadAllChats` in `packages/engine/src/global/actions/api/chats.ts` keeps the last messages of the first page until the sync is over, and `loadAndReplaceMessages` in `sync.ts` waits for several requests at once. Verified in the development build by sending 24 late messages within the first milliseconds of the sync: in 2 of 10 runs `messages.byChatId[chatId].byId` kept a second copy of the newest message under its former id. The copy is not in `listedIds`, so no list shows it, and requests with a former id still reach the right message. Another sync of the open chat keeps the copy.
