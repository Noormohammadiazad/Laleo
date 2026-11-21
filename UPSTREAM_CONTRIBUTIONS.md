# Upstream contributions

Defects and optimizations found in Telegram Web A's own code while building Laleo, kept so each can be offered back to [`Ajaxy/telegram-tt`](https://github.com/Ajaxy/telegram-tt) as an issue or pull request. [UPSTREAM.md](UPSTREAM.md) has the pins and the porting policy.

An entry belongs here only when the problem exists in unmodified Web A at the pinned commit. Problems in Laleo's own code, its fixtures or its test harness do not. Each entry gives:
- the upstream commit it was checked against;
- a category: `Bug`, `Perf`, `Race`, `Leak` or `A11y`;
- the Web A files involved;
- the symptom and how to reproduce it;
- the root cause;
- a fix written against Web A, without Laleo's abstractions.

Fixed entries carry a diff that applies to the pinned commit with `git apply`. Open entries describe the problem without a fix yet. When an entry is sent upstream, add a link to the issue or pull request; when upstream fixes it independently, note the upstream commit and keep the entry until Laleo has ported or dropped its own change.

## Fixed in Laleo

### The chat list can stay on its spinner after a cold start

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Race`
- **Files:** `src/hooks/useFolderManager.ts` (with `src/util/folderManager.ts`)
- **Laleo change:** Phase 3, `NOTICE.md` modification log (2026-11-22)

**Symptom.** On a cold start the left column sometimes keeps showing its loading spinner although the first page of chats has arrived. It recovers only when some later change makes the folder manager publish again, such as a new message or a read update. In Laleo's deterministic build, where the first chat page arrives a few milliseconds after the UI mounts, this happened in about one cold start in ten. It was not reproduced against Telegram's servers, where the first page usually arrives well after the first render, so the window is hit less often there.

**Reproduction.** Serve the first chat list page with almost no latency, for example from a local backend, and reload repeatedly. The list stays on its spinner whenever the folder manager publishes between the hook's render and its effect.

**Root cause.** Every `useFolderManagerFor*` hook reads the current value during render, but subscribes to changes in a `useEffect`, which runs later. `folderManager` recomputes in `onFullyIdle` behind a 500 ms throttle and calls only the callbacks registered at that moment (`callbacks.orderedIdsByFolderId[folderId]?.runCallbacks(...)`). A result published between the render and the effect reaches no subscriber, so the component keeps the value it rendered, `undefined` for a list that had not loaded yet.

**Fix.** Subscribe as before, then compare the current value with the rendered one and re-render once if they differ. The four hooks share one helper. Values keep their identity until the folder manager replaces them, so a reference comparison is enough.

```diff
--- a/src/hooks/useFolderManager.ts
+++ b/src/hooks/useFolderManager.ts
@@ -10,37 +10,48 @@ import {
   getUnreadOrderedIds,
 } from '../util/folderManager';
 import useForceUpdate from './useForceUpdate';
+import { useStateRef } from './useStateRef';
 
 export function useFolderManagerForOrderedIds(folderId: number) {
-  const forceUpdate = useForceUpdate();
-
-  useEffect(() => addOrderedIdsCallback(folderId, forceUpdate), [folderId, forceUpdate]);
-
-  return getOrderedIds(folderId);
+  return useFolderManagerValue(
+    () => getOrderedIds(folderId),
+    (callback) => addOrderedIdsCallback(folderId, callback),
+    folderId,
+  );
 }
 
 export function useFolderManagerForUnreadCounters() {
-  const forceUpdate = useForceUpdate();
-
-  useEffect(() => addUnreadCountersCallback(forceUpdate), [forceUpdate]);
-
-  return getUnreadCounters();
+  return useFolderManagerValue(getUnreadCounters, addUnreadCountersCallback);
 }
 
 export function useFolderManagerForChatsCount() {
-  const forceUpdate = useForceUpdate();
-
-  useEffect(() => addChatsCountCallback(forceUpdate), [forceUpdate]);
-
-  return getChatsCount();
+  return useFolderManagerValue(getChatsCount, addChatsCountCallback);
 }
 
 export function useFolderManagerForUnreadChatsByFolder() {
-  const forceUpdate = useForceUpdate();
-
-  useEffect(() => addUnreadChatsByFolderIdCallback(forceUpdate), [forceUpdate]);
+  return useFolderManagerValue(getUnreadChatsByFolderId, addUnreadChatsByFolderIdCallback);
+}
 
-  return getUnreadChatsByFolderId();
+// The value is read during render, but the subscription starts in an effect. A result the folder manager publishes
+// in between would be missed, so the effect compares the current result with the rendered one once subscribed.
+function useFolderManagerValue<T>(
+  getValue: () => T,
+  subscribe: (callback: NoneToVoidFunction) => NoneToVoidFunction,
+  key?: number,
+) {
+  const forceUpdate = useForceUpdate();
+  const value = getValue();
+  const valueRef = useStateRef(value);
+  const getValueRef = useStateRef(getValue);
+  const subscribeRef = useStateRef(subscribe);
+
+  useEffect(() => {
+    const unsubscribe = subscribeRef.current(forceUpdate);
+    if (getValueRef.current() !== valueRef.current) forceUpdate();
+    return unsubscribe;
+  }, [key, forceUpdate, getValueRef, subscribeRef, valueRef]);
+
+  return value;
 }
 
 export function useFolderManagerForUnreadOrderedIds(folderId: number, isDisabled?: boolean) {
```

### The phone call buttons have no accessible names

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `A11y`
- **Files:** `src/components/calls/phone/PhoneCallButton.tsx`
- **Laleo change:** Phase 4 (W3)

**Symptom.** In the one-to-one call window, Accept, Decline, End Call, Mute, Video and Screencast are announced by screen readers as unnamed buttons, followed by their caption as separate text. Accessibility queries such as Playwright's `getByRole('button', { name: 'Accept' })` find nothing.

**Reproduction.** Receive a call and inspect the accessibility tree of the call window: each round button has no name, and its caption is a sibling `div`.

**Root cause.** `PhoneCallButton` renders the caption next to the `Button` instead of passing it as the button's label.

**Fix.** Name the button with its caption and hide the visible caption from assistive technology, so it is not announced twice.

```diff
--- a/src/components/calls/phone/PhoneCallButton.tsx
+++ b/src/components/calls/phone/PhoneCallButton.tsx
@@ -38,10 +38,11 @@
         className={buildClassName(className, styles.button, isActive && styles.active)}
         onClick={onClick}
         disabled={isDisabled}
+        ariaLabel={label}
       >
         {customIcon || <Icon name={icon!} className={iconClassName} />}
       </Button>
-      <div className={styles.buttonText}>{label}</div>
+      <div className={styles.buttonText} aria-hidden>{label}</div>
     </div>
   );
 };
```

### An incoming message shifts a short chat that is scrolled up

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/components/middle/MessageList.tsx`
- **Laleo change:** Phase 4 (W5), `NOTICE.md` modification log (2026-12-28)

**Symptom.** While older messages of a short chat are being read, a new message at the bottom makes the whole list jump. Measured on Laleo's deterministic build at 1280×800, the message being read moved by about 800 px, from 346 px to −453 px from the top of the list. With the fix it does not move.

**Reproduction.** Open a chat with fewer than half a slice of messages whose content is at most two screens tall, scroll up to its top, and receive a message.

**Root cause.** For short chats the list gets extra height (`FORCE_MESSAGES_SCROLL_CLASS`) while a message is added, so that there is something to scroll for the send animation. The condition checks the number of messages and the height of the content, but not whether the list is at the bottom. When it is scrolled up, no animation runs, and removing the class after `SEND_FOCUS_DURATION` takes the extra height away and shifts the list.

**Fix.** Add the height only when the list was at the bottom, or while an earlier message still holds it.

```diff
--- a/src/components/middle/MessageList.tsx
+++ b/src/components/middle/MessageList.tsx
@@ -1045,10 +1045,13 @@
 
     const messageListParent = container.parentElement!;
     const hasForcedMessagesScroll = messageListParent.classList.contains(FORCE_MESSAGES_SCROLL_CLASS);
+    // The scroll animation runs only at the bottom. Anywhere else the extra height would shift the list when it goes.
+    const wasAtBottom = scrollOffsetRef.current - (prevContainerHeight || containerHeight || 0) <= BOTTOM_THRESHOLD;
     // Add extra height when few messages to allow scroll animation
     if (
       isViewportNewest
       && wasMessageAdded
+      && (wasAtBottom || hasForcedMessagesScroll)
       && !hasLiveTail
       && !isInSendCollapsePhase
       && (hasForcedMessagesScroll || (
```

### Late rows of an empty fragment land at the end of their parent

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/lib/teact/teact-dom.ts`
- **Laleo change:** Phase 5, `NOTICE.md` modification log (2026-12-28)

**Symptom.** The main menu sometimes shows the account rows below "More" instead of at the top. It happens when the menu opens before the account's data is stored, for example right after signing in or changing the language.

**Reproduction.** Render a component whose root is a fragment without children, next to another element. Make it render again while it is still empty, then give it a child: the child lands after its neighbor. In the menu the component is `AccountMenuItems`, which has no rows until `getAccountsInfo` returns some.

**Root cause.** An empty fragment holds its place with a comment node in `placeholderTarget`. `renderChildren` handles the changes from empty to filled and back, but not from empty to empty. There the new virtual fragment gets no `placeholderTarget`, so the next update does not know the place and appends. The comment node also stays in the document.

**Fix.** Hand the placeholder over to the new fragment.

```diff
--- a/src/lib/teact/teact-dom.ts
+++ b/src/lib/teact/teact-dom.ts
@@ -513,6 +513,11 @@
       currentFragment.placeholderTarget = undefined;
     }
 
+    // If staying empty, keep the placeholder for the next update
+    if (currentFragment.children.length === 0 && newFragment.children.length === 0) {
+      newFragment.placeholderTarget = currentFragment.placeholderTarget;
+    }
+
     // If transitioning from non-empty to empty, add a placeholder
     if (currentFragment.children.length > 0 && newFragment.children.length === 0) {
       const lastCurrentChild = currentFragment.children[currentFragment.children.length - 1];
```

### The wallet's app screen can close right after it opens

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Race`
- **Files:** `src/components/modals/wallet/WalletModal.tsx`
- **Laleo change:** Phase 5, `NOTICE.md` modification log (2026-12-28)

**Symptom.** After an app is disconnected, tapping another one in the list of connected apps opens its screen, and the wallet slides back to the list at once. Seen in Laleo's end-to-end tests, whose wallet keeps this logic, after a finished connection. In Web A it was found by reading the code and not reproduced against Telegram's servers.

**Reproduction.** Disconnect an app and tap another one while the list is still sliding in.

**Root cause.** `handleOpenConnectedApp` clears the finished flow in the global state and pushes the screen in local state. During a heavy animation `teactn.tsx` holds back the updates of connected components until the animation ends, while local state renders on the next frame. The effect that leaves the app screen when a flow is `done` then sees the new screen with the old flow.

**Fix.** Remember the flow that was there when the screen opened, and do not react to it.

```diff
--- a/src/components/modals/wallet/WalletModal.tsx
+++ b/src/components/modals/wallet/WalletModal.tsx
@@ -488,9 +488,13 @@
       disconnectAllWalletTonConnect(entered);
     } });
   });
+
+  const tonConnectBeforeScreenRef = useRef<typeof walletTonConnect>();
 
   const handleOpenConnectedApp = useLastCallback((session: ApiTonConnectSession) => {
-    // A flow finished on the list, such as a disconnect, would send the app screen straight back
+    // A flow finished on the list, such as a disconnect, would send the app screen straight back.
+    // The store clears it only after a running animation, so the screen also has to know which one to ignore.
+    tonConnectBeforeScreenRef.current = walletTonConnect;
     clearWalletTonConnect();
     setSelectedSessionId(session.id);
     push(WalletScreen.ConnectedApp);
@@ -503,10 +507,13 @@
 
   // The finished flow stays while the screen slides away, so the disconnect button keeps its spinner
   useEffect(() => {
-    if (walletTonConnect?.status !== 'done' || screen !== WalletScreen.ConnectedApp) return;
+    if (walletTonConnect?.status !== 'done' || walletTonConnect === tonConnectBeforeScreenRef.current
+      || screen !== WalletScreen.ConnectedApp) {
+      return;
+    }
 
     back();
-  }, [walletTonConnect?.status, screen, back]);
+  }, [walletTonConnect, screen, back]);
 
   useEffect(() => {
     if (!hasSubmittedTonConnectRef.current || !walletTonConnect || walletTonConnect.status === 'pending') return;
```

### The calendar shows a Persian month above Gregorian days

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/components/common/CalendarModal.tsx`, `src/util/localization/dateFormat.ts`
- **Laleo change:** Phase 5, `NOTICE.md` modification log (2026-12-28)

**Symptom.** In the Persian interface the calendar's title and its days belong to different calendars. For November 2026 the title reads "آبان ۱۴۰۵" (Aban 1405), while the grid below has the 30 days of November, starting on the weekday of November 1. A person who picks day 5 of "Aban" gets 5 November. The days also keep Latin digits in every language.

**Reproduction.** Switch the interface to Persian and open the calendar of the in-chat search.

**Root cause.** The grid is built with `Date`, so it is Gregorian. The title goes through `Intl.DateTimeFormat` with the language code, and the default calendar of `fa` is the Solar Hijri one.

**Fix.** Name the month in the calendar of the grid and show the days with the language's digits. A grid of the Solar Hijri calendar itself would serve Persian readers better and is a larger change.

```diff
--- a/src/util/localization/dateFormat.ts
+++ b/src/util/localization/dateFormat.ts
@@ -34,6 +34,8 @@
   anchorDate?: Date;
   includeYear?: boolean;
   includeDay?: boolean;
+  /** The calendar to name the date in, where it is not the one of the language, as beside a grid of Gregorian days. */
+  calendar?: 'gregory';
 }
 
 interface AnchorDateOptions {
@@ -57,7 +59,7 @@
 
 type AbsoluteDateTimeFormatOptions = Pick<
   Intl.DateTimeFormatOptions,
-  'weekday' | 'month' | 'day' | 'year' | 'hour' | 'minute' | 'second' | 'hourCycle'
+  'weekday' | 'month' | 'day' | 'year' | 'hour' | 'minute' | 'second' | 'hourCycle' | 'calendar'
 >;
 
 type DateTimeResultCacheOptions = {
@@ -66,6 +68,7 @@
   weekday?: WeekdayStyle;
   includeYear?: boolean;
   includeDay?: boolean;
+  calendar?: 'gregory';
 };
 
 type DateFormatCacheOptions = AbsoluteDateTimeFormatOptions | DateTimeResultCacheOptions;
@@ -260,6 +263,7 @@
       weekday: options.weekday,
       includeYear: options.includeYear,
       includeDay: options.includeDay,
+      calendar: options.calendar,
     }),
   ].join(':');
 
@@ -315,7 +319,7 @@
 function buildAbsoluteFormatterOptions(lang: LangFn, options: FormatDateTimeOptions) {
   const dateStyle = options.date ?? false;
   const timeStyle = options.time ?? false;
-  const formatterOptions: AbsoluteDateTimeFormatOptions = {};
+  const formatterOptions: AbsoluteDateTimeFormatOptions = { calendar: options.calendar };
 
   if (options.weekday) {
     formatterOptions.weekday = options.weekday === true ? 'long' : options.weekday;
--- a/src/components/common/CalendarModal.tsx
+++ b/src/components/common/CalendarModal.tsx
@@ -383,7 +383,7 @@
         <div className="month-selector">
 
           <h4>
-            {formatDateTime(lang, currentMonthAndYear, { date: 'long', includeDay: false })}
+            {formatDateTime(lang, currentMonthAndYear, { date: 'long', includeDay: false, calendar: 'gregory' })}
           </h4>
 
           <Button
@@ -425,7 +425,7 @@
               color="translucent"
               disabled
             >
-              {gridDate}
+              {lang.number(gridDate)}
             </Button>
           ))}
           {currentMonthGrid.map((gridDate) => {
@@ -447,7 +447,7 @@
                 color={isSelected ? 'primary' : 'translucent'}
                 className={buildClassName('day-button div-button', isSelected && 'selected')}
               >
-                {gridDate}
+                {lang.number(gridDate)}
               </Button>
             );
           })}
@@ -459,7 +459,7 @@
               color="translucent"
               disabled
             >
-              {gridDate}
+              {lang.number(gridDate)}
             </Button>
           ))}
         </div>
```

### Words break in the list of keyboard shortcuts

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/components/left/settings/keyboardShortcuts/SettingsKeyboardShortcuts.module.scss`
- **Laleo change:** Phase 5, `NOTICE.md` modification log (2026-12-28)

**Symptom.** Settings → Keyboard Shortcuts shows "Saved Messag/es" and "Lock by Passco/de" on macOS, with the break inside the word.

**Root cause.** The keys of a row may take up to 11rem. Rows with two combinations fill it, and the label is left with less room than its longest word.

**Fix.** Let the keys wrap earlier; each combination stays in one piece.

```diff
--- a/src/components/left/settings/keyboardShortcuts/SettingsKeyboardShortcuts.module.scss
+++ b/src/components/left/settings/keyboardShortcuts/SettingsKeyboardShortcuts.module.scss
@@ -77,7 +77,7 @@
   justify-items: end;
 
   width: max-content;
-  max-width: 11rem;
+  max-width: 9rem;
 }
 
 .layer {
```

### Topic names stay on "Loading…" in a forum shown as messages

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/components/middle/message/TopicSeparator.tsx`
- **Laleo change:** Phase 6

**Symptom.** Open a forum that is shown as messages without going through its list of topics, for example from a link. The pills between messages of different topics say "Loading…" and stay so.

**Reproduction.** Open a link to such a forum in a fresh tab, or reload while it is open.

**Root cause.** `TopicSeparator` loads one missing topic only once `areTopicsLoaded` is set, and only the list of topics in the left column loads them. When that list has not been on screen, nobody does.

**Fix.** Load the topics when a separator needs one and none are loaded.

```diff
--- a/src/components/middle/message/TopicSeparator.tsx
+++ b/src/components/middle/message/TopicSeparator.tsx
@@ -30,11 +30,12 @@ const TOPIC_ICON_SIZE = 1.25 * REM;
 const TopicSeparator = ({
   chatId, topicId, topic, chatTitle, areTopicsLoaded,
 }: OwnProps & StateProps) => {
-  const { openThread, loadTopicById } = getActions();
+  const { openThread, loadTopicById, loadTopics } = getActions();
 
   const lang = useLang();
 
   const isTopicMissing = !topic && areTopicsLoaded;
+  const shouldLoadTopics = !topic && !areTopicsLoaded;
   const title = topic ? topic.title : isTopicMissing ? chatTitle : undefined;
 
   useEffect(() => {
@@ -43,6 +44,13 @@ const TopicSeparator = ({
     }
   }, [chatId, topicId, isTopicMissing]);
 
+  // The list of topics loads them itself, and may not be on screen
+  useEffect(() => {
+    if (shouldLoadTopics) {
+      loadTopics({ chatId });
+    }
+  }, [chatId, shouldLoadTopics]);
+
   const handleClick = useLastCallback(() => {
     openThread({ chatId, threadId: topicId });
   });
```

### The transcribe button has no accessible name

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `A11y`
- **Files:** `src/components/common/TrackRow.tsx`, `src/assets/localization/fallback.strings`
- **Laleo change:** Phase 6

**Symptom.** The button next to a voice message that shows its text is announced as an unnamed button.

**Reproduction.** Open a chat with a voice message that can be transcribed and look at the accessibility tree.

**Root cause.** The button holds only an icon, which is hidden from assistive technology, and gets no `ariaLabel`.

**Fix.** Give it a label. The key is new, so run `npm run lang:ts` after applying.

```diff
--- a/src/assets/localization/fallback.strings
+++ b/src/assets/localization/fallback.strings
@@ -1559,6 +1559,7 @@
 "ChannelInaccessible" = "channel is inaccessible";
 "GroupInaccessible" = "group is inaccessible";
 "AriaPasswordToggle" = "Toggle password visibility";
+"AriaTranscript" = "Transcript";
 "NothingFound" = "Nothing found";
 "SetUrlShort" = "Link is too short";
 "SetUrlLong" = "Link is too long";
--- a/src/components/common/TrackRow.tsx
+++ b/src/components/common/TrackRow.tsx
@@ -526,6 +526,7 @@ const TrackRow = ({
           onTranscribe,
           onHideTranscription,
           variant,
+          lang('AriaTranscript'),
         )
       )}
       {contextActions && contextMenuAnchor !== undefined && (
@@ -644,6 +645,7 @@ function renderVoice(
   onClickTranscribe?: VoidFunction,
   onHideTranscription?: (isHidden: boolean) => void,
   variant?: AudioVariant,
+  transcribeLabel?: string,
 ) {
   return (
     <div className="content">
@@ -664,6 +666,7 @@ function renderVoice(
               onClickTranscribe();
             }
           }}
+          ariaLabel={transcribeLabel}
           >
             <Icon
               name={(isTranscribed || isTranscriptionError) ? 'down' : 'transcribe'}
```

### The send button of the attachment dialog has no accessible name

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `A11y`
- **Files:** `src/components/middle/composer/AttachmentModal.tsx`
- **Laleo change:** Phase 6

**Symptom.** In the dialog that sends photos and files, the main button is announced as an unnamed button.

**Reproduction.** Attach a photo and look at the accessibility tree of the dialog. A query such as Playwright's `getByRole('button', { name: 'Send' })` finds nothing.

**Root cause.** The button shows an icon and passes no label. Only its other states, "Next" and "Save", have text.

**Fix.** Label it while it shows the icon.

```diff
--- a/src/components/middle/composer/AttachmentModal.tsx
+++ b/src/components/middle/composer/AttachmentModal.tsx
@@ -981,6 +981,7 @@ const AttachmentModal = ({
                 onContextMenu={canShowCustomSendMenu ? handleContextMenu : undefined}
                 iconName={!editingMessage && !shouldSchedule && !frozenStarsForAllMessages ? 'new-send' : undefined}
                 iconClassName={styles.sendIcon}
+                ariaLabel={!editingMessage && !shouldSchedule ? lang('Send') : undefined}
               >
                 {shouldSchedule && !editingMessage ? lang('Next')
                   : editingMessage ? lang('Save') : paidSendButtonCaption}
```

### A message list replaced by a shorter one stops loading

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/components/middle/hooks/useScrollHooks.ts`
- **Laleo change:** Phase 6

**Symptom.** After a sync, a chat shows only its 20 newest messages. Scrolling up does not bring the older ones, even when they are already in the store, until the chat is opened again.

**Reproduction.** Seen in Laleo, whose list was replaced by the window around the last read message because the ids of the chat had changed during the sync. Web A takes the same branch of `loadAndReplaceMessages` when none of the messages on screen exist any more, for example after another device deleted them; that case follows from the code and was not tried on Web A itself. The 20 messages have to be short.

**Root cause.** An `IntersectionObserver` reports the trigger at the end of the list only when it enters the area around the screen. Before and after the replacement the trigger is inside that area, and 20 short messages are not tall enough to scroll it out, so it is never reported again.

**Fix.** Observe a trigger again when the first or the last message of the list changes. The observer reports the state of a newly observed element once.

```diff
--- a/src/components/middle/hooks/useScrollHooks.ts
+++ b/src/components/middle/hooks/useScrollHooks.ts
@@ -2,6 +2,7 @@
 import { useEffect, useMemo, useRef } from '../../../lib/teact/teact';
 import { getActions } from '../../../global';
 
+import type { ObserveFn } from '../../../hooks/useIntersectionObserver';
 import type { MessageListType } from '../../../types';
 import type { Signal } from '../../../util/signals';
 import { LoadMoreDirection } from '../../../types';
@@ -125,9 +126,22 @@
   });
 
   const withHistoryTriggers = messageIds && messageIds.length > 1;
-
-  useOnIntersect(backwardsTriggerRef, withHistoryTriggers ? observeIntersectionForHistory : undefined);
-  useOnIntersect(forwardsTriggerRef, withHistoryTriggers ? observeIntersectionForHistory : undefined);
+  const firstMessageId = messageIds?.[0];
+  const lastMessageId = messageIds?.[messageIds.length - 1];
+
+  // The observer reports a trigger only when it enters the area. A list that is replaced by a shorter one can leave it
+  // there, so a new first or last message observes it again.
+  const observeBackwardsTrigger = useMemo(() => (
+    withHistoryTriggers ? (...args: Parameters<ObserveFn>) => observeIntersectionForHistory(...args) : undefined
+    // eslint-disable-next-line react-hooks-static-deps/exhaustive-deps
+  ), [withHistoryTriggers, observeIntersectionForHistory, firstMessageId]);
+  const observeForwardsTrigger = useMemo(() => (
+    withHistoryTriggers ? (...args: Parameters<ObserveFn>) => observeIntersectionForHistory(...args) : undefined
+    // eslint-disable-next-line react-hooks-static-deps/exhaustive-deps
+  ), [withHistoryTriggers, observeIntersectionForHistory, lastMessageId]);
+
+  useOnIntersect(backwardsTriggerRef, observeBackwardsTrigger);
+  useOnIntersect(forwardsTriggerRef, observeForwardsTrigger);
 
   const {
     observe: observeIntersectionForFab,
```

### Signing out can lose what the next connection reports

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Race`
- **Files:** `src/global/actions/api/initial.ts` (with `src/global/init.ts`)
- **Laleo change:** Phase 7, `NOTICE.md` modification log (2026-12-29)

**Symptom.** After signing out without a page reload (`signOut` with `forceInitApi`), the sign-in screen can miss what the new connection has already said about signing in. In Laleo, whose test backend answers within milliseconds, the button for signing in by phone number was missing after most sign-outs. It was not reproduced against Telegram's servers, which answer later than the reset ends.

**Reproduction.** Serve the connection from a backend without latency and sign out of the only account.

**Root cause.** `signOut` calls `actions.reset()`, waits for `resetStorage()` and then calls `actions.initApi()`. The handler of `reset` waits for the same storage, but goes on after it: it unregisters push, clears the passcode store and the wallpapers, and only then replaces the state with `initShared({ force: true })` and `init`. Updates of the new connection that arrive before that are overwritten.

**Fix.** Keep the promise of the running reset and wait for it before `initApi`. Awaiting `getPromiseActions().reset()` is not enough, because it resolves with the first of the action's handlers.

```diff
--- a/src/global/actions/api/initial.ts
+++ b/src/global/actions/api/initial.ts
@@ -1,4 +1,5 @@
-import type { ActionReturnType } from '../../types';
+import type { RequiredGlobalActions } from '../../index';
+import type { ActionReturnType, GlobalState } from '../../types';
 import { ManagementProgress } from '../../../types';
 
 import {
@@ -47,7 +48,7 @@ import {
 } from '../../../api/gramjs';
 import { removeGlobalFromCache, removeSharedStateFromCache } from '../../cache';
 import {
-  addActionHandler, getGlobal, setGlobal,
+  addActionHandler, getGlobal, getPromiseActions, setGlobal,
 } from '../../index';
 import {
   updateManagementProgress,
@@ -57,6 +58,7 @@ import { selectTabState } from '../../selectors';
 import { selectSharedSettings } from '../../selectors/sharedState';
 import { destroySharedStatePort, resetSharedStatePort } from '../../shared/sharedStateConnector';
 
+let resetStatePromise: Promise<void> | undefined;
 let resetStoragePromise: Promise<boolean> | undefined;
 let isInitializingApi = false;
 
@@ -250,6 +252,8 @@ addActionHandler('signOut', async (global, actions, payload): Promise<void> => {
 
   actions.reset();
   await resetStorage();
+  // It ends by replacing the state, and must not drop what the next connection reports
+  await resetStatePromise;
 
   const targetAccountSlot = getFirstLoggedInAccountSlot() || 1;
   if (targetAccountSlot !== (ACCOUNT_SLOT || 1)) {
@@ -268,7 +272,12 @@ addActionHandler('requestChannelDifference', (global, actions, payload): ActionR
   void callApi('requestChannelDifference', chatId);
 });
 
-addActionHandler('reset', async (global, actions): Promise<void> => {
+addActionHandler('reset', (global, actions): Promise<void> => {
+  resetStatePromise = resetState(global, actions);
+  return resetStatePromise;
+});
+
+async function resetState<T extends GlobalState>(global: T, actions: RequiredGlobalActions) {
   cancelAllStoryUploads();
   global = { ...global, messageWidgetStorage: {}, botProfileWidgetStorage: {} };
   setGlobal(global);
@@ -297,11 +306,12 @@ addActionHandler('reset', async (global, actions): Promise<void> => {
     return;
   }
 
-  actions.initShared({ force: true });
+  const initSharedPromise = getPromiseActions().initShared({ force: true });
   Object.values(global.byTabId).forEach(({ id: otherTabId, isMasterTab }) => {
     actions.init({ tabId: otherTabId, isMasterTab });
   });
-});
+  await initSharedPromise;
+}
 
 function resetStorage() {
   if (resetStoragePromise) return resetStoragePromise;
```

### The app stays blank offline when its small scripts left the HTTP cache

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/serviceWorker/service.worker.ts` (with `index.html`, `public/compatTest.js`)
- **Laleo change:** Phase 7, `NOTICE.md` modification log (2026-12-29)

**Symptom.** An installed app that starts without a network shows an empty page, although its bundle and `index.html` are in the caches of the service worker.

**Reproduction.** Open the app twice, so that the service worker has its files. Clear the browser's HTTP cache or wait until it expires, go offline and reload.

**Root cause.** `src/index.tsx` starts only when `window.isCompatTestPassed` is set, which `public/compatTest.js` does. The page loads that file, `redirect.js`, `initialChat.js` and `view-transitions.css` by fixed names. The service worker caches files with a hash in their name, `.html` and `.wasm`, and leaves these four to the HTTP cache.

**Fix.** Answer them like `index.html`: from the network, and from the cache when it does not answer.

```diff
--- a/src/serviceWorker/service.worker.ts
+++ b/src/serviceWorker/service.worker.ts
@@ -16,7 +16,8 @@
 declare const self: ServiceWorkerGlobalScope;
 
 const CACHE_FIRST_ASSET_EXTENSIONS = 'js|css|woff2|svg|png|jpe?g|webp|avif|tgs|bin|json|wasm';
-const RE_NETWORK_FIRST_ASSETS = /\.(wasm|html)$/;
+// Scripts and styles that the page loads by a fixed name are here too; the app does not start without `compatTest.js`
+const RE_NETWORK_FIRST_ASSETS = /\.(wasm|html)$|\/(redirect|initialChat|compatTest)\.js$|\/view-transitions\.css$/;
 const RE_CACHE_FIRST_ASSETS = new RegExp(
   `(?:/assets/[^/]+|/(?:[^/]+\\.)?worker|/index)-[\\w-]{8}`
   + `\\.(${CACHE_FIRST_ASSET_EXTENSIONS})$`,
```

### The first unread message opens under the floating header

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/components/middle/MessageList.tsx` (with `src/components/middle/helpers/messageListReserves.ts`)
- **Laleo change:** Phase 7, `NOTICE.md` modification log (2026-12-29)

**Symptom.** A chat with more unread messages than fit on the screen opens with the "Unread Messages" mark and the beginning of the first unread message behind the chat's header. In Laleo's build the mark was 9.5 px below the top of the list, under a header that is 64 px high.

**Reproduction.** Open a chat whose unread messages are taller than the window.

**Root cause.** The list reaches under the floating header, and `getMessageListTopReserve` tells how far. Scrolling to a message subtracts that height; the jump to the unread mark subtracts only `UNREAD_DIVIDER_TOP`.

**Fix.**

```diff
--- a/src/components/middle/MessageList.tsx
+++ b/src/components/middle/MessageList.tsx
@@ -1267,7 +1267,7 @@
         newScrollTop = scrollTop + (newAnchorTop - (anchorTopRef.current || 0));
       } else if (unreadDivider) {
         newScrollTop = Math.min(
-          getOffsetToContainer(unreadDivider, container).top - UNREAD_DIVIDER_TOP,
+          getOffsetToContainer(unreadDivider, container).top - getMessageListTopReserve(container) - UNREAD_DIVIDER_TOP,
           effectiveScrollHeight - scrollOffset,
         );
       } else {
```

### The first chat list waits for the folder manager's throttle

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Perf`
- **Files:** `src/util/folderManager.ts`
- **Laleo change:** Phase 8

**Symptom.** Most cold starts show the first chat list about half a second later than they could. In 14 cold starts of Laleo's deterministic build, the list appeared after about 645 ms in 10 of them and after about 190 ms in the rest. With the fix, all 14 took 156 to 184 ms.

**Root cause.** `updateFolderManagerThrottled` runs at once and then at most every 500 ms. When the first page of chats lands just after a run, the list waits for the next one.

**Fix.** Skip the throttle until the main list has its first result.

```diff
--- a/src/util/folderManager.ts
+++ b/src/util/folderManager.ts
@@ -137,12 +137,22 @@ const updateFolderManagerThrottled = throttle(() => {
 
 let inited = false;
 
+function handleGlobalUpdate(global: GlobalState) {
+  // The throttle would keep the first chat list waiting
+  if (!results.orderedIdsByFolderId[ALL_FOLDER_ID] && global.chats.listIds.active) {
+    updateFolderManager(global);
+    return;
+  }
+
+  updateFolderManagerThrottled();
+}
+
 /* Getters */
 
 export function init() {
   inited = true;
 
-  addCallback(updateFolderManagerThrottled);
+  addCallback(handleGlobalUpdate);
   addActionHandler('reset', reset);
 
   const global = getGlobal();
```

### The Links tab leaves out links behind text

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/global/helpers/messageMedia.ts`, `src/global/helpers/messages.ts`
- **Laleo change:** Phase 8

**Symptom.** A message whose only link hides behind text, such as a word linked to a page, is missing from the Links tab of a profile unless the message also has a web page preview. Seen on Laleo's memory backend, which returns such a message in its search results; it was not checked against Telegram's servers.

**Root cause.** `getMessageContentIds` filters the found messages with `matchLinkInMessageText`, which only looks for a URL in the visible text. `WebLink`, which draws the row, finds the link with `getFirstLinkInMessage`, which also reads `TextUrl` entities.

**Fix.** Filter with the function the row uses. `matchLinkInMessageText` has no other callers.

```diff
--- a/src/global/helpers/messageMedia.ts
+++ b/src/global/helpers/messageMedia.ts
@@ -35,7 +35,7 @@ import { buildCollectionByKey } from '../../util/iteratees';
 import { getDocumentHasPreview } from '../../components/common/helpers/documentInfo';
 import { getPageMediaBlockMedia } from '../../components/iv/helpers/pageMedia';
 import { getPageBlocksAudios, getPageBlocksWithMedia, type PageBlockWithMedia } from './buildPageAudioById';
-import { getAttachmentMediaType, matchLinkInMessageText } from './messages';
+import { getAttachmentMediaType, getFirstLinkInMessage } from './messages';
 import { WINDOWED_MEDIA_SEARCH_TYPES } from './middleSearch';
 
 export type MediaWithThumbs = ApiPhoto | ApiVideo | ApiDocument | ApiSticker | ApiMediaExtendedPreview;
@@ -719,7 +719,7 @@ function getMessageContentValidator(contentType: ApiMessageSearchType): ((messag
       };
 
     case 'links':
-      return (message: ApiMessage) => getMessageWebPage(message) || matchLinkInMessageText(message);
+      return (message: ApiMessage) => getMessageWebPage(message) || getFirstLinkInMessage(message);
 
     case 'audio':
       return getMessageAudio;
--- a/src/global/helpers/messages.ts
+++ b/src/global/helpers/messages.ts
@@ -283,20 +283,6 @@ export function getFirstLinkInMessage(message: ApiMessage) {
   };
 }
 
-export function matchLinkInMessageText(message: ApiMessage) {
-  const { text } = message.content;
-  const match = text && text.text.match(RE_LINK);
-
-  if (!match) {
-    return undefined;
-  }
-
-  return {
-    url: match[0],
-    domain: match[3],
-  };
-}
-
 export function isOwnMessage(message: ApiMessage) {
   return message.isOutgoing;
 }
```

### Opening a chat counts as scrolling it

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Race`
- **Files:** `src/components/middle/MessageList.tsx` (with `src/components/middle/helpers/messageListReserves.ts`)
- **Laleo change:** Phase 8

**Symptom.** A date label at the top edge of a freshly opened chat is visible on one opening and hidden on the next. `useStickyDates` makes the labels sticky, and hides those that are stuck, only after the first scroll. In 18 openings of a chat with a pinned message, the list got the `scrolled` class 15 times without any scrolling by the user. With the fix it was 0 times, and turning the wheel still set it every time.

**Root cause.** The list marks its own jumps with `isScrollTopJustUpdatedRef`, and `handleScroll` skips the next event while the mark is set. The pinned message's pane opens a moment later, and `updateTopReserveWithScrollCompensation` moves the list by the height of the pane without the mark.

**Fix.** Such moves keep the list's distance to its end, so the first scroll counts only when that distance changes.

```diff
--- a/src/components/middle/MessageList.tsx
+++ b/src/components/middle/MessageList.tsx
@@ -795,7 +795,10 @@ const MessageList = ({
       return;
     }
 
-    if (!memoFocusingIdRef.current) {
+    // An opening list also scrolls itself, such as when the pinned message appears above it, and keeps its distance to
+    // the end
+    const isInPlace = Math.abs(container.scrollHeight - container.scrollTop - scrollOffsetRef.current) <= 1;
+    if (!memoFocusingIdRef.current && (isScrolled || !isInPlace)) {
       updateStickyDates(container);
     }
 
```

### Tab gets stuck in dialogs, and closing one loses the focus

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `A11y`
- **Files:** `src/util/trapFocus.ts`
- **Laleo change:** Phase 8, `NOTICE.md` modification log (2026-12-29)

**Symptom.** In a dialog with a disabled button, such as "Next" before anything is chosen, Tab stops at the element before that button and never reaches the ones after it. Rich text fields are skipped. After a dialog closes, the focus is on `<body>`, so a keyboard user starts again at the top of the page.

**Reproduction.** Open a dialog whose main button is disabled and press Tab several times. Open any dialog from a button with Enter, close it with Escape and press Tab.

**Root cause.** `focusNextWithin` collects every `button` and field by selector and calls `focus()` on the next one. On a disabled or hidden element that does nothing, `document.activeElement` stays the same, and the next press tries the same element again. Nothing remembers where the focus was before the trap.

**Fix.** Leave out elements that cannot take the focus, include editable ones, and give the focus back to the button or link that had it. Text fields already restore theirs where that does not open an on-screen keyboard.

```diff
--- a/src/util/trapFocus.ts
+++ b/src/util/trapFocus.ts
@@ -1,4 +1,11 @@
+const FOCUSABLE_SELECTOR = [
+  'button', '[href]', 'input', 'select', 'textarea', '[contenteditable="true"]', '[tabindex]:not([tabindex="-1"])',
+].join(', ');
+
 export default function trapFocus(element: HTMLElement) {
+  const { ownerDocument } = element;
+  const previousElement = ownerDocument.activeElement;
+
   function handleKeyDown(e: KeyboardEvent) {
     if (e.key !== 'Tab') {
       return;
@@ -13,13 +20,22 @@ export default function trapFocus(element: HTMLElement) {
 
   return () => {
     document.removeEventListener('keydown', handleKeyDown, false);
+
+    // Text fields take the focus back on their own, and only where that does not open the on-screen keyboard
+    const { activeElement, body } = ownerDocument;
+    if (activeElement !== body && !element.contains(activeElement)) return;
+    if (previousElement instanceof HTMLElement && previousElement.matches('button, a, [role="button"]')) {
+      previousElement.focus({ preventScroll: true });
+    }
   };
 }
 
 export function focusNextWithin(element: HTMLElement, isBackward?: boolean) {
-  const focusableElements = Array.from(
-    element.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
-  );
+  // `focus()` does nothing on a disabled or hidden element, and the next press would try the same one again
+  const focusableElements = Array.from(element.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => (
+    el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]')
+    && el.checkVisibility({ visibilityProperty: true })
+  ));
   if (!focusableElements.length) {
     return;
   }
```

### Dialogs have no accessible names

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `A11y`
- **Files:** `src/components/ui/Modal.tsx`
- **Laleo change:** Phase 8, `NOTICE.md` modification log (2026-12-29)

**Symptom.** Screen readers announce every dialog of `Modal` only as "dialog", also when it shows a title.

**Reproduction.** Open any dialog and inspect it in the accessibility tree: the element with `role="dialog"` has no name.

**Root cause.** The dialog element has neither `aria-label` nor `aria-labelledby`, and the title is an unrelated `div`.

**Fix.** Name the dialog with its title. A dialog that draws its own header is named by its first heading once it has rendered, and one without any heading takes `ariaLabel`.

```diff
--- a/src/components/ui/Modal.tsx
+++ b/src/components/ui/Modal.tsx
@@ -5,6 +5,7 @@ import {
 
 import type { TextPart } from '../../types';
 
+import { requestMeasure, requestMutation } from '../../lib/fasterdom/fasterdom';
 import buildClassName from '../../util/buildClassName';
 import captureKeyboardListeners from '../../util/captureKeyboardListeners';
 import { disableDirectTextInput, enableDirectTextInput } from '../../util/directInputManager';
@@ -20,6 +21,7 @@ import useLang from '../../hooks/useLang';
 import useLastCallback from '../../hooks/useLastCallback';
 import useLayoutEffectWithPrevDeps from '../../hooks/useLayoutEffectWithPrevDeps';
 import useShowTransition from '../../hooks/useShowTransition';
+import useUniqueId from '../../hooks/useUniqueId';
 
 import Button, { type OwnProps as ButtonProps } from './Button';
 import Menu from './Menu';
@@ -32,6 +34,7 @@ export const ANIMATION_DURATION = 200;
 
 export type OwnProps = {
   title?: string | TextPart[];
+  ariaLabel?: string;
   className?: string;
   contentClassName?: string;
   headerClassName?: string;
@@ -92,6 +95,7 @@ const Modal = (props: OwnProps) => {
   const shouldFreeze = !noFreezeOnClose && !isOpen;
   const {
     title,
+    ariaLabel,
     isLowStackPriority,
     header,
     children,
@@ -118,6 +122,7 @@ const Modal = (props: OwnProps) => {
 
   const localDialogRef = useRef<HTMLDivElement>();
   const moreButtonRef = useRef<HTMLButtonElement>();
+  const titleId = `modal-title-${useUniqueId()}`;
   const menuRef = useRef<HTMLDivElement>();
 
   const {
@@ -230,6 +235,22 @@ const Modal = (props: OwnProps) => {
     };
   }, [isOpen]);
 
+  // A header of the modal's own names it with its heading
+  useEffect(() => {
+    if (!isOpen || title || ariaLabel) return;
+
+    requestMeasure(() => {
+      const modal = modalRef.current;
+      const heading = modal?.querySelector<HTMLElement>('h1, h2, h3, h4, .modal-title, [role="heading"]');
+      if (!modal || !heading) return;
+
+      requestMutation(() => {
+        heading.id ||= titleId;
+        modal.setAttribute('aria-labelledby', heading.id);
+      });
+    });
+  }, [isOpen, title, ariaLabel, titleId, modalRef]);
+
   const lang = useLang();
 
   if (!shouldRender) {
@@ -262,7 +283,7 @@ const Modal = (props: OwnProps) => {
     return title ? (
       <div className={buildClassName('modal-header', headerClassName, isCondensedHeader && 'modal-header-condensed')}>
         {closeButton}
-        <div className="modal-title" autoFocus={!noTitleAutoFocus}>{title}</div>
+        <div id={titleId} className="modal-title" autoFocus={!noTitleAutoFocus}>{title}</div>
       </div>
     ) : closeButton;
   }
@@ -351,6 +372,8 @@ const Modal = (props: OwnProps) => {
           ref={nativeDialogRef}
           className={fullClassName}
           aria-modal="true"
+          aria-label={title ? undefined : ariaLabel}
+          aria-labelledby={title ? titleId : undefined}
         >
           {renderContent()}
         </dialog>
@@ -360,6 +383,8 @@ const Modal = (props: OwnProps) => {
           className={fullClassName}
           tabIndex={-1}
           role="dialog"
+          aria-label={title ? undefined : ariaLabel}
+          aria-labelledby={title ? titleId : undefined}
         >
           {renderContent()}
         </div>
```

### With a chat open, Tab, Enter and Space all go to the message field

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `A11y`
- **Files:** `src/components/middle/composer/MessageInput.tsx`, `src/components/middle/ScrollDownButton.tsx`, `src/components/middle/FloatingActionButtons.tsx`, `src/components/middle/search/MiddleSearch.tsx`, `src/components/middle/HeaderActions.tsx`, `src/components/left/main/LeftMainHeader.tsx`, and a new `src/util/keyboardNavigation.ts`
- **Laleo change:** Phase 8, `NOTICE.md` modification log (2026-12-29)

**Symptom.** With a chat open, nothing outside the message field can be used with the keyboard: Tab returns to the field from every control, and Enter and Space type into it instead of pressing the focused button. Further, Tab stops at controls nobody sees (the hidden "scroll down" and "next mention" buttons and the closed search of the chat), and reaching the search field of the chat list covers the chats with the search.

**Reproduction.** Open a chat and press Tab repeatedly: the focus alternates between the message field and the button after it. Focus a header button with a script and press Enter.

**Root cause.** The handler that sends what is typed anywhere to the message field takes Tab, Enter and Space too, and `captureFirstTab` does the same for the first Tab of every two seconds. The buttons and the search are hidden with `opacity` and `pointer-events`, which leaves them focusable, and the header focuses the hidden search on purpose so that iOS opens its keyboard.

**Fix.** Leave these keys to the focused control, send Tab to the message field only for its first press, and make hidden controls `inert`. iOS keeps its order of focus and animation. The new module remembers whether the user moves with Tab; its last listener belongs to the next entry.

```diff
diff --git a/src/components/left/main/LeftMainHeader.tsx b/src/components/left/main/LeftMainHeader.tsx
--- a/src/components/left/main/LeftMainHeader.tsx
+++ b/src/components/left/main/LeftMainHeader.tsx
@@ -24,2 +24,3 @@ import buildClassName from '../../../util/buildClassName';
 import captureEscKeyListener from '../../../util/captureEscKeyListener';
+import { getIsTabNavigation } from '../../../util/keyboardNavigation';
 import { formatDateTime, secondsToDate } from '../../../util/localization/dateFormat';
@@ -201,3 +202,4 @@ const LeftMainHeader = ({
   const handleSearchFocus = useLastCallback(() => {
-    if (!searchQuery) {
+    // The search covers the chats, and Tab has to get past its field to them
+    if (!searchQuery && !getIsTabNavigation()) {
       onSearchQuery('');
diff --git a/src/components/middle/FloatingActionButtons.tsx b/src/components/middle/FloatingActionButtons.tsx
--- a/src/components/middle/FloatingActionButtons.tsx
+++ b/src/components/middle/FloatingActionButtons.tsx
@@ -212,2 +212,3 @@ const FloatingActionButtons = ({
           className={buildUnreadCountButtonClassName(button)}
+          isHidden={button.isHidden}
           testId={`scroll-${button.icon}`}
@@ -222,2 +223,3 @@ const FloatingActionButtons = ({
         className={styles.unread}
+        isHidden={!withScrollDown}
         testId="scroll-down"
diff --git a/src/components/middle/HeaderActions.tsx b/src/components/middle/HeaderActions.tsx
--- a/src/components/middle/HeaderActions.tsx
+++ b/src/components/middle/HeaderActions.tsx
@@ -34,3 +34,3 @@ import {
 } from '../../global/selectors';
-import { ARE_CALLS_SUPPORTED } from '../../util/browser/windowEnvironment';
+import { ARE_CALLS_SUPPORTED, IS_IOS } from '../../util/browser/windowEnvironment';
 import { isUserId } from '../../util/entities/ids';
@@ -180,3 +180,4 @@ const HeaderActions = ({
 
-    if (noAnimation) {
+    // iOS opens its keyboard only for a focus within the press, and there the search takes it while hidden
+    if (noAnimation || !IS_IOS) {
       // The second RAF is necessary because Teact must update the state and render the async component
diff --git a/src/components/middle/ScrollDownButton.tsx b/src/components/middle/ScrollDownButton.tsx
--- a/src/components/middle/ScrollDownButton.tsx
+++ b/src/components/middle/ScrollDownButton.tsx
@@ -24,2 +24,3 @@ type OwnProps = {
   className?: string;
+  isHidden?: boolean;
   testId?: string;
@@ -34,2 +35,3 @@ const ScrollDownButton = ({
   className,
+  isHidden,
   testId,
@@ -47,3 +49,3 @@ const ScrollDownButton = ({
   return (
-    <div className={buildClassName(styles.root, className)} ref={ref} data-testid={testId}>
+    <div className={buildClassName(styles.root, className)} ref={ref} inert={isHidden} data-testid={testId}>
       <Button
diff --git a/src/components/middle/composer/MessageInput.tsx b/src/components/middle/composer/MessageInput.tsx
--- a/src/components/middle/composer/MessageInput.tsx
+++ b/src/components/middle/composer/MessageInput.tsx
@@ -34,4 +34,5 @@ import focusEditableElement from '../../../util/focusEditableElement';
 import { CODE_HIGHLIGHTING_CHANGED_META, subscribeToCodeLanguageLoad } from '../../../util/highlightCode';
+import { getIsTabNavigation } from '../../../util/keyboardNavigation';
 import { getIsKeyboardShortcut, markKeyboardShortcutHandled } from '../../../util/keyboardShortcuts';
-import { debounce, fastRaf, throttleWith } from '../../../util/schedulers';
+import { fastRaf, throttleWith } from '../../../util/schedulers';
 import { getUtf8Length } from '../../../util/text/textFormat';
@@ -113,3 +114,2 @@ const MAX_MESSAGE_INPUT_HEIGHT = 160;
 const MAX_STORY_MODAL_INPUT_HEIGHT = 128;
-const TAB_INDEX_PRIORITY_TIMEOUT = 2000;
 const MAX_REMAINING_LENGTH_TO_SHOW = 100;
@@ -118,2 +118,4 @@ const IGNORE_KEYS = [
 ];
+// They press the control that has the keyboard focus
+const CONTROL_KEYS = ['Enter', ' '];
 
@@ -684,2 +686,3 @@ const MessageInput = ({
       if (!shouldHandleDocumentKeyDown) return;
+      if (e.key === 'Tab' || (CONTROL_KEYS.includes(e.key) && target.matches(':focus-visible'))) return;
 
@@ -719,12 +722,6 @@ const MessageInput = ({
   useEffect(() => {
-    const captureFirstTab = debounce((e: KeyboardEvent) => {
-      if (e.key === 'Tab' && !getIsDirectTextInputDisabled()) {
-        e.preventDefault();
-        requestMutation(focusInput);
-      }
-    }, TAB_INDEX_PRIORITY_TIMEOUT, true, false);
-
     function handleTab(e: KeyboardEvent) {
       const target = e.target as HTMLElement | undefined;
-      if (target?.closest?.(TEXT_FIELD_SELECTOR)) {
+      if (e.shiftKey || getIsTabNavigation() || getIsDirectTextInputDisabled() || target?.matches?.(':focus-visible')
+        || target?.closest?.(TEXT_FIELD_SELECTOR)) {
         return false;
@@ -732,3 +729,4 @@ const MessageInput = ({
 
-      captureFirstTab(e);
+      e.preventDefault();
+      requestMutation(focusInput);
       return undefined;
diff --git a/src/components/middle/search/MiddleSearch.tsx b/src/components/middle/search/MiddleSearch.tsx
--- a/src/components/middle/search/MiddleSearch.tsx
+++ b/src/components/middle/search/MiddleSearch.tsx
@@ -767,2 +767,3 @@ const MiddleSearch = ({
       ref={ref}
+      inert={!isActive && !IS_IOS}
     >
diff --git a/src/util/keyboardNavigation.ts b/src/util/keyboardNavigation.ts
new file mode 100644
--- /dev/null
+++ b/src/util/keyboardNavigation.ts
@@ -0,0 +1,50 @@
+// SPDX-License-Identifier: GPL-3.0-only
+
+import { requestMutation } from '../lib/fasterdom/fasterdom';
+
+const CLASS_NAME = 'is-tab-navigation';
+const BUTTON_BY_ROLE_SELECTOR = '[role="button"]:not(button, a[href])';
+
+let isTabNavigation = false;
+
+// While bubbling, so that a handler of Tab still learns how the user moved before this press
+window.addEventListener('keydown', (e) => {
+  if (e.key !== 'Tab') return;
+
+  isTabNavigation = true;
+  updateClassName(true);
+});
+
+window.addEventListener('keydown', (e) => {
+  if (e.key !== 'Tab' && e.key !== 'Shift') isTabNavigation = false;
+}, true);
+
+// Browsers press native buttons with Enter and Space, but not elements that are buttons by their role
+window.addEventListener('keydown', (e) => {
+  const { target } = e;
+  if (e.defaultPrevented || e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
+  if (!(target instanceof HTMLElement) || !target.matches(BUTTON_BY_ROLE_SELECTOR)) return;
+
+  e.preventDefault();
+  target.click();
+});
+
+window.addEventListener('pointerdown', () => {
+  isTabNavigation = false;
+  updateClassName(false);
+}, true);
+
+// Whether the user is moving from one control to the next with Tab
+export function getIsTabNavigation() {
+  return isTabNavigation;
+}
+
+// The class shows the focus until the pointer is used again, see `src/styles/focus.scss`
+function updateClassName(shouldShowFocus: boolean) {
+  const { classList } = document.documentElement;
+  if (classList.contains(CLASS_NAME) === shouldShowFocus) return;
+
+  requestMutation(() => {
+    classList.toggle(CLASS_NAME, shouldShowFocus);
+  });
+}
```

### Buttons, rows and menus do not answer Enter, Space and screen readers

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `A11y`
- **Files:** `src/components/ui/Button.tsx`, `src/components/ui/ListItem.tsx`, `src/components/ui/Menu.tsx`, `src/components/ui/MenuItem.tsx`, `src/components/ui/Tab.tsx`, `src/components/ui/TabList.tsx`, `src/components/ui/Folder.tsx`, `src/hooks/useFastClick.ts` and the keyboard helpers
- **Laleo change:** Phase 8, `NOTICE.md` modification log (2026-12-29)

**Symptom.** On a device without touch, Enter and Space do nothing on a focused button, and neither does the "press" of a screen reader. Chat rows, folder tabs and the tabs of a profile cannot be opened, and tabs and folders cannot be reached at all. An open menu ignores the arrow keys unless the focus is already in it, and closing it with Escape loses the focus.

**Reproduction.** On a desktop without a touch screen, move to any button with Tab and press Enter. With VoiceOver, press a button with Control-Option-Space.

**Root cause.** For speed, controls act on `mousedown` and set no `click` handler, but keys and assistive technology send only `click`. Rows and tabs are `div` elements, which browsers do not press with keys, and `useListItemInteraction` handles keys only for the new `Row`.

**Fix.** Act on a `click` whose `detail` is 0, which is one without a pointer; `mousedown` stays as fast as before. Turn on the key handling that rows already have, give tabs and folders a role and a place in the Tab order, move the focus into a menu with the first arrow key, and return it when the menu closes. The listener for elements with `role="button"` is in `src/util/keyboardNavigation.ts` of the previous entry.

```diff
diff --git a/src/components/middle/news/NewsFeed.tsx b/src/components/middle/news/NewsFeed.tsx
--- a/src/components/middle/news/NewsFeed.tsx
+++ b/src/components/middle/news/NewsFeed.tsx
@@ -500,3 +500,2 @@ const NewsFeed = ({
           activeTab={activeTab}
-          withKeyboardNavigation
           onSwitchTab={handleSwitchTab}
diff --git a/src/components/ui/Button.tsx b/src/components/ui/Button.tsx
--- a/src/components/ui/Button.tsx
+++ b/src/components/ui/Button.tsx
@@ -197,2 +197,4 @@ const Button = ({
 
+  const hasFastClick = !IS_TOUCH_ENV && !noFastClick;
+
   const handleMouseDown = useLastCallback((e: React.MouseEvent<HTMLButtonElement>) => {
@@ -204,3 +206,3 @@ const Button = ({
 
-    if (!IS_TOUCH_ENV && e.button === MouseButton.Main && !noFastClick) {
+    if (hasFastClick && e.detail && e.button === MouseButton.Main) {
       handleClick(e);
@@ -209,2 +211,7 @@ const Button = ({
 
+  // Keys and screen readers click without a pointer, which `detail` shows
+  const handleClickEvent = useLastCallback((e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => {
+    if (!hasFastClick || !e.detail) handleClick(e);
+  });
+
   const renderIcon = () => {
@@ -290,3 +297,3 @@ const Button = ({
       className={fullClassName}
-      onClick={IS_TOUCH_ENV || noFastClick ? handleClick : undefined}
+      onClick={handleClickEvent}
       onContextMenu={onContextMenu}
diff --git a/src/components/ui/Folder.tsx b/src/components/ui/Folder.tsx
--- a/src/components/ui/Folder.tsx
+++ b/src/components/ui/Folder.tsx
@@ -87,2 +87,5 @@ const Folder = ({
       className={buildClassName(styles.folder, isActive && styles.active, className)}
+      role="button"
+      tabIndex={0}
+      aria-current={isActive || undefined}
       onClick={handleClick}
diff --git a/src/components/ui/ListItem.tsx b/src/components/ui/ListItem.tsx
--- a/src/components/ui/ListItem.tsx
+++ b/src/components/ui/ListItem.tsx
@@ -119,3 +119,3 @@ const ListItem = ({
     isTouched, role, tabIndex, ariaDisabled,
-    handleClick, handleMouseDown, handleContextMenu: handleButtonContextMenu,
+    handleClick, handleMouseDown, handleKeyDown, handleKeyUp, handleContextMenu: handleButtonContextMenu,
   } = useListItemInteraction<HTMLElement, any>({
@@ -128,2 +128,3 @@ const ListItem = ({
     hasContextMenu: Boolean(contextActions),
+    hasKeyboardActivation: true,
     onClick,
@@ -189,2 +190,4 @@ const ListItem = ({
         onMouseDown={handleMouseDown}
+        onKeyDown={handleKeyDown}
+        onKeyUp={handleKeyUp}
         onContextMenu={handleButtonContextMenu}
diff --git a/src/components/ui/Menu.tsx b/src/components/ui/Menu.tsx
--- a/src/components/ui/Menu.tsx
+++ b/src/components/ui/Menu.tsx
@@ -1,3 +1,3 @@
 import {
-  beginHeavyAnimation, type ElementRef, memo, useEffect, useRef,
+  beginHeavyAnimation, type ElementRef, memo, useLayoutEffect, useRef,
 } from '../../lib/teact/teact';
@@ -54,2 +54,3 @@ type OwnProps =
 const ANIMATION_DURATION = 200;
+const ITEM_SELECTOR = '.MenuItem:not(.disabled), [role="menuitemradio"]:not(:disabled)';
 
@@ -97,6 +98,26 @@ const Menu = ({
 
-  useEffect(
-    () => (isOpen ? captureKeyboardListeners({ onEsc: handleEsc }, targetDocument) : undefined),
-    [isOpen, handleEsc, targetDocument],
-  );
+  // The focus often stays on what opened the menu, so the first press moves it into the menu
+  const handleArrowDown = useLastCallback((e: KeyboardEvent) => {
+    const bubble = bubbleRef.current;
+    const firstItem = bubble?.querySelector<HTMLElement>(ITEM_SELECTOR);
+    if (!firstItem || bubble!.contains(targetDocument.activeElement)) return false;
+
+    e.preventDefault();
+    firstItem.focus({ preventScroll: true });
+    return true;
+  });
+
+  // In the layout phase, before the next key can move the focus away from the opener
+  useLayoutEffect(() => {
+    if (!isOpen) return undefined;
+
+    const bubble = bubbleRef.current;
+    const opener = targetDocument.activeElement as HTMLElement | undefined;
+    const release = captureKeyboardListeners({ onEsc: handleEsc, onDown: handleArrowDown }, targetDocument);
+
+    return () => {
+      release();
+      if (bubble?.querySelector(':focus-visible')) opener?.focus({ preventScroll: true });
+    };
+  }, [isOpen, handleEsc, targetDocument, bubbleRef]);
 
@@ -115,3 +136,3 @@ const Menu = ({
   const navigateWithKeyboard = useKeyboardListNavigation(
-    bubbleRef, isOpen, undefined, '.MenuItem:not(.disabled), [role="menuitemradio"]:not(:disabled)', true,
+    bubbleRef, isOpen, undefined, ITEM_SELECTOR, true,
   );
diff --git a/src/components/ui/MenuItem.tsx b/src/components/ui/MenuItem.tsx
--- a/src/components/ui/MenuItem.tsx
+++ b/src/components/ui/MenuItem.tsx
@@ -89,2 +89,3 @@ const MenuItem = (props: MenuItemProps) => {
     }
+    e.preventDefault();
     onClick(e, clickArg);
diff --git a/src/components/ui/Tab.tsx b/src/components/ui/Tab.tsx
--- a/src/components/ui/Tab.tsx
+++ b/src/components/ui/Tab.tsx
@@ -137,2 +137,4 @@ const Tab = ({
       className={buildClassName('Tab', onClick && 'Tab--interactive', className)}
+      role={onClick ? 'button' : undefined}
+      tabIndex={onClick ? 0 : undefined}
       onClick={handleClick}
diff --git a/src/components/ui/TabList.tsx b/src/components/ui/TabList.tsx
--- a/src/components/ui/TabList.tsx
+++ b/src/components/ui/TabList.tsx
@@ -40,3 +40,2 @@ type OwnProps = {
   fadeMaskClassName?: string;
-  withKeyboardNavigation?: boolean;
   onSwitchTab: (index: number) => void;
@@ -57,3 +56,2 @@ const TabList = ({
   fadeMaskClassName,
-  withKeyboardNavigation,
   renderExtra,
@@ -146,3 +144,3 @@ const TabList = ({
     const stringEmoticon = typeof tab.emoticon === 'string' ? tab.emoticon : undefined;
-    const isFocusable = withKeyboardNavigation && !isIndicator;
+    const isFocusable = !isIndicator;
 
@@ -189,3 +187,3 @@ const TabList = ({
       ref={containerRef}
-      role={withKeyboardNavigation ? 'tablist' : undefined}
+      role="tablist"
       className={buildClassName(
diff --git a/src/hooks/useFastClick.ts b/src/hooks/useFastClick.ts
--- a/src/hooks/useFastClick.ts
+++ b/src/hooks/useFastClick.ts
@@ -8,3 +8,7 @@ export function useFastClick<T extends HTMLDivElement | HTMLButtonElement>(callb
   const handler = useLastCallback((e: EventArg<T>) => {
-    if (e.type === 'mousedown' && e.button !== MouseButton.Main) {
+    if (e.type === 'mousedown' && (e.button !== MouseButton.Main || !e.detail)) {
+      return;
+    }
+    // Keys and screen readers click without a pointer, which `detail` shows
+    if (e.type === 'click' && !IS_TOUCH_ENV && e.detail) {
       return;
@@ -17,3 +21,3 @@ export function useFastClick<T extends HTMLDivElement | HTMLButtonElement>(callb
     ? { handleClick: callback ? handler : undefined }
-    : { handleMouseDown: callback ? handler : undefined };
+    : { handleClick: callback ? handler : undefined, handleMouseDown: callback ? handler : undefined };
 }
diff --git a/src/hooks/useKeyboardListNavigation.ts b/src/hooks/useKeyboardListNavigation.ts
--- a/src/hooks/useKeyboardListNavigation.ts
+++ b/src/hooks/useKeyboardListNavigation.ts
@@ -34,3 +34,4 @@ const useKeyboardListNavigation = (
 
-    if (e.keyCode === 13 && onSelectWithEnter) {
+    // An item with the focus has already handled its key
+    if (e.keyCode === 13 && onSelectWithEnter && !e.defaultPrevented) {
       onSelectWithEnter(focusedIndex);
diff --git a/src/hooks/useSelectWithEnter.ts b/src/hooks/useSelectWithEnter.ts
--- a/src/hooks/useSelectWithEnter.ts
+++ b/src/hooks/useSelectWithEnter.ts
@@ -10,3 +10,3 @@ const useSendWithEnter = (
   const handleKeyDown = useLastCallback((e: KeyboardEvent) => {
-    if (e.key !== 'Enter') return;
+    if (e.key !== 'Enter' || e.defaultPrevented) return;
     const isFocused = buttonRef.current === document.activeElement;
diff --git a/src/util/captureKeyboardListeners.ts b/src/util/captureKeyboardListeners.ts
--- a/src/util/captureKeyboardListeners.ts
+++ b/src/util/captureKeyboardListeners.ts
@@ -15,2 +15,4 @@ type Handlers = Record<HandlerName, Handler[]>;
 
+const FOCUSED_BUTTON_SELECTOR = ':is(button, a[href]):focus-visible';
+
 const keyToHandlerName: Record<string, HandlerName> = {
@@ -86,2 +88,7 @@ function handleKeyDown(e: KeyboardEvent) {
 
+  // Enter presses the button that has the keyboard focus, not the main button of the dialog
+  if (e.key === 'Enter' && (e.target as Element).matches?.(FOCUSED_BUTTON_SELECTOR)) {
+    return;
+  }
+
   const handlers = handlersByDocument.get(e.currentTarget as Document)!;
```

### "Translate Entire Chat" offers nothing until the translate button is on too

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/components/middle/message/Message.tsx`
- **Laleo change:** Phase 8, `NOTICE.md` modification log (2026-12-29)

**Symptom.** With the default settings, "Show Translate Button" off and "Translate Entire Chat" on, a chat in a foreign language never gets the translate button in its header. It appears once "Show Translate Button" is on as well. The other way round, with only "Show Translate Button" on, the menu of a message offers to translate languages the user excluded under "Do Not Translate".

**Reproduction.** Sign in with a Premium account in a browser that detects languages, keep the default translation settings and open a chat with ten or more messages in a language you have not excluded. The header shows no translate button.

**Root cause.** `Message` detects the language of its text only when `areTranslationsEnabled && shouldDetectChatLanguage`. The first flag stands for the menu of single messages and follows `canTranslate`, the second for whole chats and follows `canTranslateChats`. Each of them needs the detected language by itself: `useDetectChatLanguage` for the chat, `selectCanTranslateMessage` for the excluded languages.

**Fix.** Detect the language when either of them needs it.

```diff
--- a/src/components/middle/message/Message.tsx
+++ b/src/components/middle/message/Message.tsx
@@ -911,7 +911,7 @@
   const textForLanguageDetection = useMemo(() => textMessage && extractMessageText(textMessage)?.text, [textMessage]);
   const getDetectedLanguage = useTextLanguage(
     textForLanguageDetection,
-    !(areTranslationsEnabled && shouldDetectChatLanguage) || isTypingDraft,
+    !(areTranslationsEnabled || shouldDetectChatLanguage) || isTypingDraft,
     getIsMessageListReady,
   );
   useDetectChatLanguage(message, getDetectedLanguage, !shouldDetectChatLanguage, getIsMessageListReady);
```

### The call window cuts off "mute" and "decline" on a phone

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/components/calls/phone/PhoneCall.module.scss`
- **Laleo change:** Phase 8, `NOTICE.md` modification log (2026-12-29)

**Symptom.** On a phone the window of an incoming call is 3 rem narrower than the screen and shows three of its five buttons. "Unmute" is outside on the left and "Decline" on the right, so a call can be accepted but not declined.

**Reproduction.** Receive a call on a screen narrower than 450 px.

**Root cause.** Two things add up. The stylesheet widens the window with `max-width: 100% !important`, but `Modal.scss` sets `max-width: calc(100vw - 3rem) !important` inside `@layer ui.modal`, and for important declarations the layered one wins. And the row of buttons takes 29 rem, five times 5 rem and four gaps, with nothing that lets it shrink.

**Fix.** Set `min-width`, which beats `max-width` and is not important in `Modal.scss`, and keep the row within the window, where its buttons shrink evenly.

```diff
--- a/src/components/calls/phone/PhoneCall.module.scss
+++ b/src/components/calls/phone/PhoneCall.module.scss
@@ -38,7 +38,8 @@
 
 .single-column {
   :global(.modal-dialog) {
-    max-width: 100% !important;
+    // Beats the `max-width` of `Modal`, whose `!important` wins from inside a cascade layer
+    min-width: 100%;
     margin: 0;
     border-radius: 0;
   }
@@ -160,9 +161,13 @@
 
 .buttons {
   user-select: none;
+
   position: absolute;
   bottom: 1rem;
-  display: flex;
+
+  display: flex;
+
+  max-width: 100%;
 }
 
 .leave {
```

### A burst of messages throws the reader of a short chat to its end

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Race`
- **Files:** `src/components/middle/MessageList.tsx`
- **Laleo change:** Phase 8, `NOTICE.md` modification log (2026-12-29)

**Symptom.** In a chat with fewer than 20 loaded messages, someone reads further up while many messages arrive at once. The older messages disappear from the list for a moment, and the list stands among the new ones.

**Reproduction.** Open a chat with 16 tall messages, scroll up by a screen and receive 24 messages within one or two frames. It happened in about 1 of 30 runs in a browser that draws with the processor.

**Root cause.** While a list holds few messages, an effect loads more around the last read one if they do not fill the screen. It measures `container.firstElementChild`, which is the slide of `Transition` and always as tall as the list, so the condition is true for every chat with few messages. The first new message runs the effect; when its action runs, the rest has arrived, and "around the last read message" is the newest half of a slice. The list loses the element that keeps its position.

**Fix.** Measure the messages, as other code in the file does. A chat that fills the screen then asks for nothing, and it saves the request that every such chat made when it opened.

```diff
--- a/src/components/middle/MessageList.tsx
+++ b/src/components/middle/MessageList.tsx
@@ -936,7 +936,7 @@
 
     if (!messageIds || messageIds.length === 1 || (
       messageIds.length < MESSAGE_LIST_SLICE / 2
-      && (container.firstElementChild as HTMLDivElement).clientHeight <= container.offsetHeight
+      && (container.querySelector('.messages-container')?.clientHeight || 0) <= container.offsetHeight
     )) {
       loadMoreAround();
     }
```

`FORCE_MESSAGES_SCROLL_CLASS` is set by the same measurement a few lines below, with the same result for every chat with few messages.

### The first load carries the drawing code of the media editor

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Perf`
- **Files:** `src/util/videoProcessingQueue.ts`
- **Laleo change:** Phase 8, `NOTICE.md` modification log (2026-12-29)

**Symptom.** The script that every start downloads and parses holds the shaders, layers, crop and color adjustments of the media editor: 30 KB minified, 11 KB after gzip in Laleo's build.

**Root cause.** Signing out cancels story uploads, so `src/global/actions/api/initial.ts` imports `storyUploadQueue.ts`, which imports `videoProcessingQueue.ts`. That one imports `layerFrames.ts` and `layers.ts`, which only the export of an edited video or animation needs.

**Fix.** Import both when an export starts. The editor that made the edit has usually loaded them by then.

```diff
--- a/src/util/videoProcessingQueue.ts
+++ b/src/util/videoProcessingQueue.ts
@@ -3,10 +3,6 @@
 import type { CancellableCallback } from './PostMessageConnector';
 
 import { SUPPORTED_PHOTO_CONTENT_TYPES } from '../config';
-import {
-  getLayerFramesDuration, hasMissingStickerFrames, loadLayerFrames,
-} from '../components/ui/mediaEditor/render/layerFrames';
-import { closeLayerFrames } from '../components/ui/mediaEditor/render/layers';
 import { revokeAttachmentUrls } from './attachments';
 import { fetchBlob } from './files';
 import { cancelVideoProcessing, requestVideoProcessing } from './launchVideoProcessingWorker';
@@ -121,6 +117,13 @@
   progressCallback: CancellableCallback,
   isAnimation?: boolean,
 ): Promise<ExportedMedia | undefined> {
+  // The queue is part of the first load, and the editor is not
+  const [
+    { getLayerFramesDuration, hasMissingStickerFrames, loadLayerFrames }, { closeLayerFrames },
+  ] = await Promise.all([
+    import('../components/ui/mediaEditor/render/layerFrames'),
+    import('../components/ui/mediaEditor/render/layers'),
+  ]);
   const layerFrames = await loadLayerFrames(doc.layers, processing.outputSize, { shouldRenderText: true });
   if (progressCallback.isCanceled) {
     closeLayerFrames(layerFrames);
```

### Whoever signs in after logging out can land in Settings

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Race`
- **Files:** `src/util/init.ts`, `src/global/actions/api/initial.ts`
- **Laleo change:** Phase 8, `NOTICE.md` modification log (2026-12-29)

**Symptom.** Log out from Settings and sign in again on the same page. The app opens Settings instead of the chat list. Other state of the tab can survive the same way, such as an open search.

**Reproduction.** On a phone layout: open Settings, choose "Log Out" and sign in by phone number. With a backend that answers at once it happens every time.

**Root cause.** `resetState` starts `initShared` and then `init` for every tab. `init` replaces the state of the tab with a new one. `initShared` runs `initGlobal(true)`, which copies `byTabId` of the state it was called with, waits for the cache and the passcode store, and then writes that copy into the global state. When the storage answers after `init`, the old tab comes back.

**Fix.** Read the tabs from the current state right before writing it. The new state then says that the interface is not ready, which `UiLoader` takes for an account switch, so mark it as ready like `applyUnlockedState` in `passcode.ts` does.

```diff
--- a/src/global/actions/api/initial.ts
+++ b/src/global/actions/api/initial.ts
@@ -300,6 +300,8 @@
   actions.initShared({ force: true });
   Object.values(global.byTabId).forEach(({ id: otherTabId, isMasterTab }) => {
     actions.init({ tabId: otherTabId, isMasterTab });
+    // `UiLoader` reads the reset of this state as an account switch and covers the sign-in screens
+    actions.setIsUiReady({ uiReadyState: 2, tabId: otherTabId });
   });
 });
 
--- a/src/util/init.ts
+++ b/src/util/init.ts
@@ -51,10 +51,6 @@
 
   global = await applyPasscodeStateOnBoot(global);
 
-  if (force) {
-    global.byTabId = prevGlobal.byTabId;
-  }
-
   if (!cache) { // Try loading shared state separately
     const storedSharedState = await loadCachedSharedState();
     if (storedSharedState) {
@@ -79,6 +75,11 @@
     await ensureDekForUnlockedSession(currentGlobal);
     if (cache) setupCaching();
     return;
+  }
+
+  if (force) {
+    // Signing out resets the tabs while this function waits for the storage
+    global.byTabId = currentGlobal.byTabId;
   }
 
   setGlobal(global);
```

### The account menu can show a letter instead of the picture

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Race`
- **Files:** `src/hooks/useMultiaccountInfo.ts`
- **Laleo change:** Phase 8, `NOTICE.md` modification log (2026-12-29)

**Symptom.** On a slow device or connection, the main menu shows the first letter of the name where the picture of the account belongs, for up to a minute.

**Reproduction.** Make the picture of the account take 2.5 seconds, for example by delaying the callback of `HTMLCanvasElement.prototype.toBlob`, and open the main menu.

**Root cause.** `storeAccountData` waits for a lock before it writes, and `refresh` runs right after the call and reads the entry from before. With a fast picture the throttle of `refresh` hides this, because a second call within a second is delayed. A later one reads at once, and without a passcode nothing announces the write, so the next chance is the refresh of every minute.

**Fix.** Refresh after the write.

```diff
--- a/src/hooks/useMultiaccountInfo.ts
+++ b/src/hooks/useMultiaccountInfo.ts
@@ -44,9 +44,7 @@
       color,
       isPremium: currentUser.isPremium,
       phone: currentUser.phoneNumber,
-    });
-
-    refresh();
+    }).then(refresh);
   }, [
     isUpdater, currentUser?.emojiStatus?.documentId, currentUser?.firstName, currentUser?.id, currentUser?.lastName,
     currentUser?.color, currentUser?.isPremium, currentUser?.phoneNumber, refresh, isSynced,
@@ -62,7 +60,7 @@
     canvas.height = img.height;
     ctx.drawImage(img, 0, 0);
     const dataUrl = canvas.toDataURL('image/png');
-    storeAccountData(ACCOUNT_SLOT, { avatarUri: dataUrl });
+    await storeAccountData(ACCOUNT_SLOT, { avatarUri: dataUrl });
 
     refresh();
   });
```

### A password that is filled in at once leaves the button disabled

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Race`
- **Files:** `src/components/common/PasswordForm.tsx`
- **Laleo change:** 1.0.0, `NOTICE.md` modification log (2026-12-29)

**Symptom.** A password that a script, a password manager or a paste puts into the field right as its screen appears stays visible, but the button under it stays disabled until something else is typed.

**Reproduction.** In a browser test, open "Set Password" in the settings and fill the field as soon as it exists. Input within the first frame, about 15 ms, is lost every time.

**Root cause.** The effect that empties the form when its screen becomes active also runs after the first render. Teact runs effects with the next frame, so input that arrives before is handled and then reset. The value of the field goes from empty to empty between the renders, so nothing corrects the text on the screen.

**Fix.** Reset in a layout effect, which runs together with the render.

```diff
--- a/src/components/common/PasswordForm.tsx
+++ b/src/components/common/PasswordForm.tsx
@@ -1,6 +1,6 @@
 import type { ChangeEvent } from 'react';
 import {
-  memo, type TeactNode, useEffect, useRef, useState,
+  memo, type TeactNode, useEffect, useLayoutEffect, useRef, useState,
 } from '../../lib/teact/teact';
 
 import { MIN_PASSWORD_LENGTH } from '../../config';
@@ -68,7 +68,8 @@
   const [canSubmit, setCanSubmit] = useState(false);
   const focusDelayTimeoutMs = isMobile ? 550 : 400;
 
-  useEffect(() => {
+  // A plain effect would run after the first input could arrive, and drop it
+  useLayoutEffect(() => {
     if (shouldResetValue) {
       setPassword('');
       setCanSubmit(false);
```

## Open

### Numeric fields refuse Persian and Arabic digits

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/components/auth/AuthCode.tsx`, `src/components/common/CalendarModal.tsx`, `src/components/modals/birthday/BirthdaySetupModal.tsx`, `src/components/payment/PaymentInfo.tsx` and other fields with a numeric `inputMode`

**Symptom.** A Persian or Arabic keyboard types ۰–۹ or ٠–٩. The login code, the birthday, the time and the amount fields drop these characters, so nothing appears.

**Root cause.** The handlers filter with `/[^\d]/`, and `\d` matches only ASCII digits.

**Direction.** Convert the digits before the handlers run. Laleo does it in one place, a capturing `input` listener for numeric fields (`packages/engine/src/util/latinDigits.ts`).

### Parts of a right-to-left interface stay on the left

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/components/main/Main.scss`, `src/components/gili/modal/Modal.module.scss`, `src/components/gili/layout/Island.module.scss`, `src/components/ui/ListItem.scss`

**Symptom.** With Persian or Arabic, section titles and descriptions in Settings are aligned to the left although their rows are mirrored. A name in Latin letters sits at the left end of a mirrored row, away from its icon. Dialogs of the `gili` library keep their left-to-right layout, so a date in a wallet row reads in the wrong order and the period of a sentence lands on the wrong side.

**Root cause.** `#Main` sets `text-align: left`, which text with `dir="rtl"` inherits. `ListItem` uses `text-align: initial` with `unicode-bidi: plaintext`, which follows the text and not the row. The dialogs set no direction.

**Direction.** `text-align: start` for the side columns, `match-parent` for names in rows, and a direction on the dialog's body. Laleo has these rules in one stylesheet (`packages/engine/src/styles/rtl.scss`), keyed on a class of the root element.

### Some numbers ignore the digits of the language

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `Bug`
- **Files:** `src/components/left/main/ChatFolderTabList.tsx`, `src/components/ui/Tab.tsx`, `src/components/ui/Folder.tsx`, `src/components/ui/RangeSlider.tsx`, `src/components/left/settings/SettingsMain.tsx`, `src/components/left/settings/SettingsPrivacy.tsx`, `src/components/left/settings/SettingsStickers.tsx`

**Symptom.** Folder badges, slider values and counters in Settings show "39" next to chat badges that show "۳۹".

**Root cause.** These components print the number itself, while the others use `lang.number`.

**Direction.** Wrap the values in `lang.number`, as Laleo does.

### Many icon buttons and fields have no accessible names

- **Upstream:** `Ajaxy/telegram-tt@5ccf8da`
- **Category:** `A11y`
- **Files:** among others `src/components/ui/{ListItem,RangeSlider}.tsx`, `src/components/ui/mediaEditor/`, `src/components/common/{CalendarModal,LinkField,PasswordForm,VerifiedIcon}.tsx`, `src/components/middle/message/poll/PollOption.tsx`, `src/components/story/`

**Symptom.** Buttons that show only an icon are announced as "button": the arrows and time fields of the calendar, rotate and flip in the media editor, the arrows of galleries and stories, the status button, "more" buttons in rows. Sliders have neither a name nor a readable value, and the options of a poll are unnamed radio buttons.

**Reproduction.** Read the accessibility tree over the DevTools protocol (`Accessibility.getFullAXTree`) with these screens open and list the nodes with the role `button`, `slider`, `radio`, `switch` or `textbox` and an empty name.

**Notes.** Laleo names them with strings of its own (`Aria…` in `fallback.strings`). Web A takes its strings from Telegram's translation platform, so the keys have to be added there first; that is why this entry has no diff.
