// SPDX-License-Identifier: GPL-3.0-only

import type { LaleoAdapter } from '../adapter';
import type { ProtocolChat, ProtocolMessage } from '../entities';
import type { MessageRef, PeerRef, UserRef } from '../refs';
import type { ReportStep, Switch } from '../settings';
import type { NewStory } from '../stories';
import type { ProtocolUpdate } from '../updates';
import type { Check, ConformanceHarness, ConformanceOptions } from './helpers';

import { isProtocolError } from '../errors';
import {
  assert, assertNewestFirst, assertPeersPresent, assertSendersPresent, findChatWithHistory, getPeerKey, PAGE_SIZE,
  pause,
} from './helpers';

// Checks of the capabilities an adapter may leave out. Each skips what the manifest does not declare. They change only
// what they made themselves, or put it back.

const HOUR = 3600;
const DAY = 86400;
const MAX_REPORT_STEPS = 5;
const SCANNED_CHATS = 100;
const SCANNED_MESSAGES = 50;
const MIN_GRAPH_POINTS = 2;
const UPDATE_WAIT_MS = 2000;
const POLL_INTERVAL_MS = 50;

export const FAMILY_CHECKS: Check[] = [
  { name: 'edits, pins and deletions of a message arrive as updates', run: checkMessageActions },
  { name: 'drafts are kept and dropped', run: checkDrafts },
  { name: 'scheduled messages wait, change and are sent on demand', run: checkScheduled },
  { name: 'forwards keep their origin unless they are anonymous', run: checkForward },
  { name: 'reactions are set, counted and taken back', run: checkReactions },
  { name: 'polls count votes and close', run: checkPolls },
  { name: 'to-do items are done and reopened', run: checkTodos },
  { name: 'topics hold their own messages', run: checkTopics },
  { name: 'comments open from a post', run: checkComments },
  { name: 'global search finds messages and peers', run: checkGlobalSearch },
  { name: 'chat list settings arrive as updates', run: checkChatListSettings },
  { name: 'folders are made, changed and deleted', run: checkFolders },
  { name: 'a group is made, run and deleted', run: checkManagement },
  { name: 'the parts of a chat read back as they were set', run: checkChatParts },
  { name: 'the parts of a profile read back as they were set', run: checkProfileParts },
  { name: 'account settings read back as they were set', run: checkSettings },
  { name: 'reports end after a few answers', run: checkReporting },
  { name: 'stickers and GIFs are listed with their media', run: checkStickers },
  { name: 'articles, widgets and statistics are well-formed', run: checkContent },
  { name: 'language tools answer in order', run: checkLanguageTools },
  { name: 'stories are posted, changed, kept and deleted', run: checkStories },
  { name: 'the feed pages back in time and remembers what is read', run: checkFeed },
  { name: 'a group call starts, lists its participants and ends', run: checkGroupCall },
  { name: 'mini apps open with an absolute URL', run: checkMiniApps },
];

async function checkMessageActions(harness: ConformanceHarness, options: ConformanceOptions) {
  const { adapter, updates } = harness;
  const { messages, manifest: { capabilities: { messaging } } } = adapter;
  const { ref } = await sendText(harness, options, 'Conformance edit');
  const { chat, id } = ref;

  if (messages.edit) {
    const edited = await messages.edit(ref, { text: { text: 'Conformance edited' } });
    assert(edited.text?.text === 'Conformance edited' && Boolean(edited.editedAt), 'An edit was not applied');
    await expectUpdate(updates, (update) => update.type === 'message.edit' && update.message.ref.id === id, 'an edit');
  }

  if (messages.setPinned && messages.pinned) {
    await messages.setPinned(ref, true, { isSilent: true });
    assert((await messages.pinned(chat)).items.some((item) => item.ref.id === id), 'A pinned message is not listed');
    await expectUpdate(updates, (update) => update.type === 'message.pin' && update.ids.includes(id), 'a pin');
    await messages.setPinned(ref, false, { isSilent: true });
    assert(!(await messages.pinned(chat)).items.some((item) => item.ref.id === id), 'An unpinned message is listed');
  }

  if (messages.link) {
    const link = await messages.link(ref);
    assert(link === undefined || URL.canParse(link), 'A message link is not an absolute URL');
  }

  if (messages.delete) {
    await messages.delete(chat, [id], messaging.deletion!.scopes[0]);
    assert(!(await messages.byIds(chat, [id])).items.length, 'A deleted message can still be read');
    await expectUpdate(updates, (update) => (
      update.type === 'message.delete' && update.refs.some((item) => item.id === id)
    ), 'a deletion');
  }
}

async function checkDrafts({ adapter, updates }: ConformanceHarness, options: ConformanceOptions) {
  const { messages, chats } = adapter;
  if (!messages.saveDraft) return;

  const chat = await getTestChat(adapter, options);
  await messages.saveDraft(chat, { text: { text: 'Conformance draft' } });
  await expectUpdate(updates, (update) => (
    update.type === 'draft' && update.draft?.text.text === 'Conformance draft'
  ), 'a saved draft');
  const entry = (await chats.entry?.(chat))?.items[0];
  assert(!entry || entry.draft?.text.text === 'Conformance draft', 'The chat list lacks a saved draft');
  await messages.saveDraft(chat, undefined);
  await expectUpdate(updates, (update) => update.type === 'draft' && !update.draft, 'a dropped draft');
}

async function checkScheduled({ adapter, updates }: ConformanceHarness, options: ConformanceOptions) {
  const { scheduled, send, history } = adapter.messages;
  if (!scheduled) return;

  const chat = await getTestChat(adapter, options);
  const sendAt = Math.floor(Date.now() / 1000) + DAY;
  const { ref } = await send({
    chat, clientId: 'conformance-scheduled', draft: { text: { text: 'Conformance later' } }, sendAt,
  });
  const listed = (await scheduled.list(chat)).items.find((item) => item.ref.id === ref.id);
  assert(listed?.date === sendAt, 'A scheduled message is not listed with its time');
  const latest = await history({ chat, direction: 'older', limit: 1 });
  assert(latest.items[0].text?.text !== 'Conformance later', 'A scheduled message appeared in the history');

  await scheduled.reschedule(ref, sendAt + HOUR);
  assert((await scheduled.list(chat)).items.some(({ date }) => date === sendAt + HOUR), 'A new time was not applied');
  await scheduled.sendNow(chat, [ref.id]);
  await expectUpdate(updates, (update) => update.type === 'scheduled.delete' && update.ids.includes(ref.id),
    'a scheduled message leaving its list');
  await expectUpdate(updates, (update) => (
    update.type === 'message.new' && update.message.text?.text === 'Conformance later'
  ), 'a scheduled message being sent');
}

async function checkForward(harness: ConformanceHarness, options: ConformanceOptions) {
  const { forward } = harness.adapter.messages;
  if (!forward) return;

  const { ref: { chat, id } } = await sendText(harness, options, 'Conformance forward');
  const query = { from: chat, ids: [id], to: chat };
  const [copy] = await forward({ ...query, clientIds: ['conformance-forward'] });
  assert(copy.text?.text === 'Conformance forward' && Boolean(copy.forward), 'A forward lost its text or origin');
  const [anonymous] = await forward({ ...query, clientIds: ['conformance-copy'], isAnonymous: true });
  assert(!anonymous.forward, 'An anonymous forward names its origin');
}

async function checkReactions(harness: ConformanceHarness, options: ConformanceOptions) {
  const { adapter: { reactions }, updates } = harness;
  if (!reactions) return;

  const [{ reaction }] = await reactions.catalog();
  const { ref } = await sendText(harness, options, 'Conformance reaction');
  await reactions.set(ref, [reaction]);
  await expectUpdate(updates, (update) => (
    update.type === 'reactions' && update.message.id === ref.id
    && update.reactions.results.some(({ count, chosenOrder }) => count === 1 && chosenOrder === 0)
  ), 'a reaction of the current user');
  const { items } = await reactions.reactors(ref, { limit: PAGE_SIZE });
  assert(items.length === 1, `One reaction lists ${items.length} people`);
  await reactions.set(ref, []);
  await expectUpdate(updates, (update) => (
    update.type === 'reactions' && update.message.id === ref.id && !update.reactions.results.length
  ), 'a reaction taken back');
}

async function checkPolls({ adapter, updates }: ConformanceHarness, options: ConformanceOptions) {
  const { polls } = adapter;
  if (!polls) return;

  const { ref, poll } = await adapter.messages.send({
    chat: await getTestChat(adapter, options),
    clientId: 'conformance-poll',
    draft: { poll: { question: { text: 'Tea?' }, options: [{ text: 'Yes' }, { text: 'No' }], isPublic: true } },
  });
  assert(poll?.options.length === 2 && poll.question.text === 'Tea?', 'A sent poll lost its question or options');

  const optionId = poll.options[0].id;
  const voted = await polls.vote(ref, [optionId]);
  assert(voted.options[0].isChosen && voted.options[0].voteCount === 1, 'A vote was not counted');
  await expectUpdate(updates, (update) => (
    update.type === 'poll' && update.poll.id === poll.id && Boolean(update.poll.options[0].isChosen)
  ), 'a vote');
  assert((await polls.voters(ref, { optionId, limit: PAGE_SIZE })).items.length === 1, 'A voter is not listed');
  assert(!(await polls.vote(ref, [])).options[0].isChosen, 'A vote was not taken back');
  assert((await polls.close(ref)).isClosed, 'A poll did not close');
}

async function checkTodos({ adapter, updates }: ConformanceHarness, options: ConformanceOptions) {
  const { todos } = adapter;
  if (!todos) return;

  const { ref } = await adapter.messages.send({
    chat: await getTestChat(adapter, options),
    clientId: 'conformance-todo',
    draft: { todo: { title: { text: 'List' }, items: [{ id: 1, text: { text: 'First' } }] } },
  });
  await todos.setDone(ref, { done: [1], reopened: [] });
  await todos.add(ref, [{ id: 2, text: { text: 'Second' } }]);
  await expectUpdate(updates, (update) => (
    update.type === 'message.edit' && update.message.todo?.items.length === 2
    && Boolean(update.message.todo.items[0].doneBy)
  ), 'a changed list');
}

async function checkTopics({ adapter, updates }: ConformanceHarness) {
  const { topics } = adapter;
  if (!topics) return;

  const chat = await findChat(adapter, (item) => Boolean(item.topics) && canManageTopics(item));
  if (!chat) return;

  const topic = await topics.create(chat, { title: 'Conformance topic' });
  await expectUpdate(updates, (update) => update.type === 'topic.upsert' && update.topic.id === topic.id, 'a topic');
  const message = await adapter.messages.send({
    chat, thread: topic.id, clientId: 'conformance-topic', draft: { text: { text: 'In a topic' } },
  });
  assert(message.thread === topic.id, 'A message sent to a topic lost it');
  const history = await adapter.messages.history({
    chat, thread: topic.id, direction: 'older', limit: PAGE_SIZE,
  });
  assertSendersPresent(history);
  assert(history.items.some(({ ref }) => ref.id === message.ref.id), 'A topic lacks its message');
  assert(history.items.every(({ thread }) => thread === topic.id), 'A topic holds messages of another one');

  await topics.edit(chat, topic.id, { title: 'Conformance renamed' });
  assert((await topics.byIds(chat, [topic.id])).items[0]?.title === 'Conformance renamed', 'A topic kept its title');
  await topics.delete(chat, topic.id);
  assert(!(await topics.byIds(chat, [topic.id])).items.length, 'A deleted topic is still there');
}

async function checkComments({ adapter }: ConformanceHarness) {
  const { comments } = adapter;
  if (!comments) return;

  const post = await findMessage(adapter, (message) => Boolean(message.comments?.count));
  if (!post) return;

  const thread = await comments.open(post.ref);
  assert(getPeerKey(thread.chat) === getPeerKey(post.comments!.chat), 'The comments opened in another chat');
  assert(thread.root.length > 0, 'The comments have no post on top');
  const history = await adapter.messages.history({
    chat: thread.chat, thread: thread.root[0].ref.id, direction: 'older', limit: PAGE_SIZE,
  });
  assertNewestFirst(history, adapter.manifest.ordering);
  assert(history.items.length === Math.min(post.comments!.count, PAGE_SIZE), 'The comments do not match their count');
}

async function checkGlobalSearch({ adapter }: ConformanceHarness, options: ConformanceOptions) {
  const { search } = adapter;
  if (!search?.global || !search.peers) return;

  const chat = await getTestChat(adapter, options);
  const { items } = await adapter.messages.history({ chat, direction: 'older', limit: SCANNED_MESSAGES });
  const text = items.find((message) => message.text?.text)?.text?.text;
  if (text) {
    const found = await search.global({ text, limit: PAGE_SIZE });
    assert(found.items.length > 0, 'A search in all chats did not find a message');
    assertSendersPresent(found);
  }

  const { user } = await adapter.account.self();
  const peers = await search.peers(user.firstName);
  const listed = new Set([...peers.users ?? [], ...peers.chats ?? []].map(({ ref }) => getPeerKey(ref)));
  assert([...peers.known, ...peers.others].every((ref) => listed.has(getPeerKey(ref))), 'A found peer has no details');
}

async function checkChatListSettings({ adapter, updates }: ConformanceHarness, options: ConformanceOptions) {
  const { chats } = adapter;
  const chat = await getTestChat(adapter, options);
  const { pinned, items } = await chats.list({ limit: PAGE_SIZE });
  const wasPinned = Boolean(pinned?.some((entry) => getPeerKey(entry.chat) === getPeerKey(chat)));
  const entry = [...pinned ?? [], ...items].find((item) => getPeerKey(item.chat) === getPeerKey(chat));

  if (chats.setPinned) {
    await chats.setPinned(chat, !wasPinned);
    await expectUpdate(updates, (update) => update.type === 'chat.pin' && update.isPinned === !wasPinned, 'a pin');
    await chats.setPinned(chat, wasPinned);
  }
  if (chats.setArchived) {
    await chats.setArchived(chat, true);
    const archived = await chats.list({ isArchived: true, limit: SCANNED_CHATS });
    assert([...archived.pinned ?? [], ...archived.items].some((item) => getPeerKey(item.chat) === getPeerKey(chat)),
      'An archived chat is not in the archive');
    await chats.setArchived(chat, false);
  }
  if (chats.setNotify) {
    const mutedUntil = Math.floor(Date.now() / 1000) + HOUR;
    await chats.setNotify(chat, { mutedUntil });
    await expectUpdate(updates, (update) => (
      update.type === 'chat.notify' && update.settings.mutedUntil === mutedUntil
    ), 'a muted chat');
    await chats.setNotify(chat, { mutedUntil: entry?.notify?.mutedUntil ?? 0 });
  }
  if (chats.setUnreadMark) {
    await chats.setUnreadMark(chat, true);
    await expectUpdate(updates, (update) => update.type === 'chat.unreadMark' && update.isMarked, 'an unread mark');
    await chats.setUnreadMark(chat, false);
  }
}

async function checkFolders({ adapter, updates }: ConformanceHarness, options: ConformanceOptions) {
  const { folders } = adapter;
  if (!folders?.create || !folders.edit || !folders.delete) return;

  const chat = await getTestChat(adapter, options);
  const folder = await folders.create({ title: { text: 'Conformance' }, includedChats: [chat] });
  await expectUpdate(updates, (update) => (
    update.type === 'folders' && update.folders.some(({ id }) => id === folder.id)
  ), 'a new folder');
  await folders.edit(folder.id, { title: { text: 'Renamed' }, includedChats: [chat] });
  assert((await folders.list()).find(({ id }) => id === folder.id)?.title.text === 'Renamed', 'A folder kept its name');
  await folders.delete(folder.id);
  assert(!(await folders.list()).some(({ id }) => id === folder.id), 'A deleted folder is still listed');
}

async function checkManagement({ adapter, updates }: ConformanceHarness) {
  const { management } = adapter;
  if (!management) return;

  const { chat } = await management.create({ kind: 'channel', title: 'Conformance group' });
  assert(chat.membership?.role === 'owner', 'The maker of a group does not own it');
  await expectUpdate(updates, (update) => (
    update.type === 'chat.added' && getPeerKey(update.entry.chat) === getPeerKey(chat.ref)
  ), 'a new chat');
  const members = await management.members(chat.ref, { filter: 'recent', limit: PAGE_SIZE });
  assert(members.items.length === 1 && members.items[0].role === 'owner', 'A new group lists other members');

  await management.edit(chat.ref, { title: 'Conformance renamed', about: 'About' });
  await expectUpdate(updates, (update) => (
    update.type === 'chat.upsert' && update.chat.title === 'Conformance renamed'
  ), 'a renamed chat');
  assert((await adapter.chats.full(chat.ref))?.about === 'About', 'A description was not saved');

  if (management.setMemberTitle) {
    const { user: { ref: self } } = await adapter.account.self();
    await management.setMemberTitle(chat.ref, self, 'Host');
    const titled = await management.members(chat.ref, { filter: 'recent', limit: PAGE_SIZE });
    assert(titled.items[0].title === 'Host', 'The title of a member was not saved');
  }

  if (management.invites) {
    const { invites } = management;
    const invite = await invites.create(chat.ref, { title: 'Conformance', maxUses: 1 });
    assert((await invites.list(chat.ref, {})).some(({ hash }) => hash === invite.hash), 'An invite is not listed');
    assert((await invites.preview(invite.hash))?.title === 'Conformance renamed', 'An invite does not name its chat');
    await invites.revoke(chat.ref, invite.hash);
    assert(!(await invites.list(chat.ref, {})).some(({ hash }) => hash === invite.hash), 'A revoked invite is active');
  }

  if (adapter.messages.deleteFrom) {
    const { user: { ref: self } } = await adapter.account.self();
    const { ref } = await adapter.messages.send({
      chat: chat.ref, clientId: 'conformance-history', draft: { text: { text: 'History' } },
    });
    await adapter.messages.deleteFrom(chat.ref, self);
    const { items } = await adapter.messages.byIds(chat.ref, [ref.id]);
    assert(!items.length, 'The messages of a member were not deleted');
  }

  await management.delete(chat.ref);
  await expectUpdate(updates, (update) => (
    update.type === 'chat.removed' && getPeerKey(update.chat) === getPeerKey(chat.ref)
  ), 'a deleted chat');
}

async function checkChatParts({ adapter, updates }: ConformanceHarness, options: ConformanceOptions) {
  const {
    messages, chats, translation, search, contacts, peers,
  } = adapter;
  const chat = await getTestChat(adapter, options);

  if (messages.atDate) {
    const { items: [last] } = await messages.history({ chat, direction: 'older', limit: 1 });
    assert((await messages.atDate(chat, last.date))?.id !== undefined, 'No message was found by its date');
    const later = await messages.atDate(chat, last.date + DAY);
    assert(later?.id === last.ref.id, 'A date after the last message must give the last message');
  }
  if (messages.autoDelete) {
    const { autoDelete } = messages;
    await autoDelete.set(chat, DAY);
    await expectUpdate(updates, (update) => (
      update.type === 'chat.upsert' && getPeerKey(update.chat.ref) === getPeerKey(chat)
      && update.chat.autoDeleteSeconds === DAY
    ), 'the auto-delete timer of a chat');
    await autoDelete.set(chat, 0);
    const seconds = await autoDelete.default();
    await autoDelete.setDefault(DAY);
    assert(await autoDelete.default() === DAY, 'The auto-delete timer of new chats does not read back');
    await autoDelete.setDefault(seconds);
  }
  if (messages.senders) {
    const senders = await messages.senders.list(chat);
    assertPeersPresent(senders);
  }
  if (translation?.setOffered) {
    await translation.setOffered(chat, false);
    const full = chat.kind === 'user' ? await peers.full(chat as UserRef) : await chats.full(chat);
    assert(full?.isTranslationOff, 'Translations are still offered in a chat');
    await translation.setOffered(chat, true);
  }
  if (search?.publicPosts) {
    const posts = await search.publicPosts({ text: 'a', limit: PAGE_SIZE });
    assert(posts.items.every(({ date }, index) => !index || posts.items[index - 1].date >= date),
      'Public posts are not listed newest first');
    assertSendersPresent(posts);
  }

  const contact = (await contacts?.list())?.find(({ ref }) => ref.id !== chat.id)?.ref;
  if (contact && contacts?.setNote) {
    const before = (await peers.full(contact))?.note;
    await contacts.setNote(contact, { text: 'Conformance' });
    assert((await peers.full(contact))?.note?.text === 'Conformance', 'A note about a person does not read back');
    await contacts.setNote(contact, before ?? { text: '' });
  }
  if (contact && chats.setProtected) {
    await chats.setProtected(contact, true);
    assert((await peers.full(contact))?.protectedBy?.includes('self'), 'A protected chat does not read back');
    await chats.setProtected(contact, false);
  }
}

async function checkProfileParts({ adapter: { account, profile, peers } }: ConformanceHarness) {
  const { user } = await account.self();
  const readFull = () => peers.full(user.ref);
  const before = await readFull();

  if (profile?.setBirthday) {
    await profile.setBirthday({ day: 29, month: 2 });
    assert((await readFull())?.birthday?.day === 29, 'A birthday does not read back');
    await profile.setBirthday(before?.birthday);
  }
  if (profile?.channels) {
    const channels = await profile.channels.list();
    assertPeersPresent(channels);
    const [channel] = channels.peers;
    if (channel) {
      await profile.channels.set(channel);
      assert((await readFull())?.channel?.id === channel.id, 'The channel of a profile does not read back');
      await profile.channels.set(before?.channel);
    }
  }
  if (profile?.music) {
    const { tracks, total } = await profile.music.list(user.ref, { offset: 0, limit: PAGE_SIZE });
    assert(total >= tracks.length, 'A profile has fewer tracks than it lists');
  }
  if (peers.similar) assertPeersPresent(await peers.similar());
}

async function checkSettings(harness: ConformanceHarness) {
  const { adapter, updates } = harness;
  const {
    profile, privacy, blocking, notifications, account, contacts, manifest: { capabilities },
  } = adapter;

  if (profile && capabilities.profile!.fields.includes('name')) {
    const { user } = await account.self();
    await profile.edit({ firstName: 'Conformance' });
    await expectUpdate(updates, (update) => (
      update.type === 'user.upsert' && update.user.firstName === 'Conformance'
    ), 'a new name');
    await profile.edit({ firstName: user.firstName });
    const handle = user.handles?.find(({ kind }) => kind !== 'domain');
    if (handle) assert(await profile.isHandleAvailable(handle.value), 'The user\'s own handle is not theirs to keep');
  }

  for (const key of capabilities.privacy?.keys ?? []) {
    const rule = await privacy!.get(key);
    assert((await privacy!.set(key, { ...rule, audience: 'nobody' })).audience === 'nobody', `${key} was not set`);
    assert((await privacy!.get(key)).audience === 'nobody', `${key} does not read back`);
    await privacy!.set(key, rule);
  }

  const contact = (await contacts?.list())?.[0]?.ref;
  if (blocking && contact) {
    await blocking.setBlocked(contact, true);
    assert((await blocking.list({ limit: SCANNED_CHATS })).peers.some(({ id }) => id === contact.id),
      'A blocked user is not listed');
    await expectUpdate(updates, (update) => update.type === 'peer.block' && update.isBlocked, 'a blocked user');
    await blocking.setBlocked(contact, false);
  }

  if (notifications) {
    const { groups } = await notifications.defaults();
    await notifications.setDefault('groups', { hasSound: false });
    assert((await notifications.defaults()).groups.hasSound === false, 'A notification default was not saved');
    await notifications.setDefault('groups', { hasSound: groups.hasSound ?? true });
  }

  await checkSwitch(privacy?.autoArchive, 'privacy.autoArchive');
  await checkSwitch(privacy?.hiddenReadTime, 'privacy.hiddenReadTime');
  await checkSwitch(notifications?.contactJoined, 'notifications.contactJoined');
  await checkSwitch(adapter.folders?.tags, 'folders.tags');
  await checkPassword(harness);
  await checkAccount(harness);
}

async function checkSwitch(setting: Switch | undefined, name: string) {
  if (!setting) return;

  const isOn = await setting.isOn();
  await setting.set(!isOn);
  assert(await setting.isOn() === !isOn, `\`${name}\` does not read back`);
  await setting.set(isOn);
}

async function checkAccount({ adapter: { account, media, gifts } }: ConformanceHarness) {
  if (account.webSessions) {
    const { sessions } = await account.webSessions.list();
    assert(sessions.every(({ id, domain }) => id && domain), 'A session on a website lacks its id or domain');
  }
  if (account.deletion) {
    const days = await account.deletion.days();
    await account.deletion.setDays(days + 1);
    assert(await account.deletion.days() === days + 1, 'The time until an unused account goes was not saved');
    await account.deletion.setDays(days);
  }
  if (media.wallpapers) {
    const wallpapers = await media.wallpapers();
    assert(new Set(wallpapers.map(({ id }) => id)).size === wallpapers.length, 'Two wallpapers share an id');
  }
  if (gifts?.acceptance) {
    const acceptance = await gifts.acceptance.get();
    await gifts.acceptance.set({ ...acceptance, refused: ['unique'] });
    assert((await gifts.acceptance.get()).refused?.join() === 'unique', 'The refused gifts do not read back');
    await gifts.acceptance.set(acceptance);
  }
}

async function checkPassword({ adapter }: ConformanceHarness) {
  const { password } = adapter.account;
  if (!password || (await password.info()).hasPassword) return;

  await password.set({ next: 'conformance-password', hint: 'Suite' });
  assert((await password.info()).hint === 'Suite', 'A password hint was not saved');
  const error = await password.check('wrong').then(() => undefined, (err: unknown) => err);
  assert(isProtocolError(error) && error.code === 'INVALID', 'A wrong password must reject with `INVALID`');
  if (password.recoveryEmail) {
    const { codeLength } = await password.recoveryEmail.request('conformance-password', 'suite@example.org');
    assert(codeLength > 0, 'The code of a recovery address has no length');
  }
  await password.remove('conformance-password');
  assert(!(await password.info()).hasPassword, 'A removed password is still asked for');
}

async function checkReporting({ adapter }: ConformanceHarness, options: ConformanceOptions) {
  const { reporting } = adapter;
  if (!reporting) return;

  const peer = await getTestChat(adapter, options);
  let step: ReportStep = await reporting.report({ peer });
  let option: string | undefined;
  for (let i = 0; step.type !== 'done' && i < MAX_REPORT_STEPS; i++) {
    option = step.type === 'choose' ? step.options[step.options.length - 1].id : step.option;
    step = await reporting.report({ peer, option, comment: step.type === 'comment' ? 'Conformance' : undefined });
  }
  assert(step.type === 'done', 'A report never ends');
}

async function checkStickers({ adapter }: ConformanceHarness) {
  const { stickers, gifs } = adapter;
  if (stickers) {
    for (const { id, shortName, count } of await stickers.installed()) {
      const byId = await stickers.set({ id });
      assert(byId?.stickers.length === count, `Sticker set ${id} does not hold ${count} stickers`);
      assert((await stickers.set({ shortName }))?.set.id === id, `Sticker set ${id} is not found by its short name`);
    }
    for (const set of await stickers.customEmojiSets?.() ?? []) {
      const { stickers: items } = (await stickers.set({ id: set.id }))!;
      assert(items.every(({ isEmoji }) => isEmoji), `Set ${set.id} mixes stickers and custom emoji`);
      const refs = items.map(({ ref }) => ref);
      assert((await stickers.customEmoji!(refs)).length === refs.length, 'Custom emoji are not found by their refs');
    }
  }

  const [gif] = await gifs?.saved() ?? [];
  if (gif) {
    await gifs!.setSaved(gif.ref, false);
    assert(!(await gifs!.saved()).some(({ ref }) => ref === gif.ref), 'A removed GIF is still saved');
    await gifs!.setSaved(gif.ref, true);
  }
}

async function checkProfileWidget({ widgets, chats, peers }: LaleoAdapter) {
  if (!widgets) return;

  const { items } = await chats.list({ limit: SCANNED_CHATS });
  for (const { chat } of items) {
    const widget = chat.kind === 'user' ? (await peers.full({ kind: 'user', id: chat.id }))?.widget : undefined;
    if (!widget) continue;

    assert(Boolean(widget.html), 'The widget of a profile has no page');
    if (!widget.canQuery) return;
    const answer = await widgets.query({ bot: { kind: 'user', id: chat.id } }, '{}');
    assert(answer === undefined || typeof answer === 'string', 'A profile widget got an answer that is not a string');
    return;
  }
}

async function checkContent({ adapter }: ConformanceHarness) {
  const { articles, statistics, widgets } = adapter;

  const partial = articles?.message && await findMessage(adapter, ({ article }) => Boolean(article?.isPartial));
  if (partial) {
    const whole = await articles.message!(partial.ref);
    assert(Boolean(whole) && !whole!.isPartial && whole!.blocks.length > partial.article!.blocks.length,
      'The whole of a long message is not longer than its beginning');
  }

  const widget = widgets && await findMessage(adapter, (message) => Boolean(message.widget?.canQuery));
  if (widget) {
    const answer = await widgets.query(widget.ref, '{}');
    assert(answer === undefined || typeof answer === 'string', 'A widget got an answer that is not a string');
  }
  await checkProfileWidget(adapter);

  if (!statistics) return;

  const { items } = await adapter.chats.list({ limit: SCANNED_CHATS });
  for (const { chat } of items) {
    if (chat.kind === 'user' || !(await adapter.chats.full(chat))?.canViewStatistics) continue;

    const { period, graphs } = await statistics.chat(chat);
    assert(period.from < period.to, 'Statistics cover no time');
    for (const source of Object.values(graphs)) {
      const graph = 'token' in source ? await statistics.graph!(source.token) : source;
      assert(graph.x.length >= MIN_GRAPH_POINTS, 'A graph has too few points');
      assert(graph.lines.every(({ values }) => values.length === graph.x.length), 'A graph line misses some points');
    }
    return;
  }
}

async function checkLanguageTools(harness: ConformanceHarness, options: ConformanceOptions) {
  const { adapter, updates } = harness;
  const {
    translation, summaries, transcription, assistant,
  } = adapter;

  if (translation) {
    const texts = await translation.texts([{ text: 'One' }, { text: 'Two' }], 'fa');
    assert(texts.length === 2, 'Translations do not match their texts');
  }
  if (summaries) {
    const { ref } = await sendText(harness, options, 'First. Second. Third.');
    assert(Boolean((await summaries.message(ref)).text), 'A summary is empty');
  }

  const voice = transcription && await findMessage(adapter, ({ media }) => media?.type === 'voice');
  if (voice) {
    const { id, isPending } = await transcription.message(voice.ref);
    if (isPending) {
      await expectUpdate(updates, (update) => (
        update.type === 'transcription' && update.id === id && !update.isPending
      ), 'the rest of a transcription');
    }
  }

  if (!assistant) return;

  const { text } = await assistant.rewrite({ text: { text: 'can we meet' }, shouldFixMistakes: true });
  assert(Boolean(text), 'The assistant returned nothing');
  if (assistant.setChatStyle) {
    const chat = await getTestChat(adapter, options);
    await assistant.setChatStyle(chat, { shouldAddEmoji: true });
    await expectUpdate(updates, (update) => (
      update.type === 'chat.writingStyle' && Boolean(update.style?.shouldAddEmoji)
    ), 'the writing style of a chat');
    await assistant.setChatStyle(chat, undefined);
  }
  if (!assistant.tones) return;

  const { tones } = assistant;
  const tone = await tones.create({ title: 'Conformance', prompt: 'Short' });
  assert((await tones.list()).some(({ id }) => id === tone.id), 'A new tone is not listed');
  await tones.delete(tone.id);
  assert(!(await tones.list()).some(({ id }) => id === tone.id), 'A deleted tone is still listed');
}

async function checkStories({ adapter }: ConformanceHarness) {
  const { account, media, stories } = adapter;
  if (!stories) return;

  const { user: { ref: self } } = await account.self();
  const lists = await stories.list({});
  lists.peers.forEach(({ peer, stories: { length } }) => {
    assert(length > 0, `The story list has ${getPeerKey(peer)} without a story`);
  });

  const { posting, kept } = stories;
  if (!posting || !media.upload) return;

  assert((await posting.check(self)).isAllowed, 'The current user cannot post a story');
  const picture = await media.upload(new Blob(['story'], { type: 'image/png' }), { fileName: 'story.png' });
  const content: NewStory = {
    media: { type: 'photo', ref: picture, width: 1, height: 1 },
    caption: { text: 'Conformance' },
    areas: [{
      type: 'link', url: 'https://example.org/', x: 50, y: 50, width: 40, height: 10, rotation: 0,
    }],
    audience: { audience: 'contacts' },
    lifetime: DAY,
  };
  const story = await posting.post(self, content, 'conformance-story');
  const ref = { peer: self, id: story.id };
  const readStory = async () => (await stories.peer(self))?.stories.find(({ id }) => id === story.id);
  assert((await posting.post(self, content, 'conformance-story')).id === story.id, 'A retry posted a second story');
  assert((await readStory())?.areas?.length === 1, 'A new story lost its link');

  await posting.edit(ref, { caption: { text: 'Changed' } });
  await posting.setAudience(ref, { audience: 'nobody' });
  const edited = await readStory();
  assert(edited?.caption?.text === 'Changed', 'A new caption did not arrive');
  assert(edited?.audience?.audience === 'nobody', 'A new audience did not arrive');

  if (kept) {
    await kept.setKept(ref, true);
    const { stories: listed } = await kept.list(self, { limit: PAGE_SIZE });
    assert(listed.some(({ id }) => id === story.id), 'A kept story is not on the profile');
    const archive = await kept.archive(self, { limit: PAGE_SIZE });
    assert(archive.stories.some(({ id }) => id === story.id), 'A story is not in the archive');
  }

  await stories.delete(ref);
  assert(!(await readStory()), 'A deleted story is still there');
}

async function checkFeed({ adapter: { feed } }: ConformanceHarness) {
  if (!feed) return;

  const sources = { folderIds: [] };
  const first = await feed.following({ limit: PAGE_SIZE, sources });
  assertFeedOrder(first.messages);
  const last = first.messages[first.messages.length - 1];
  if (!last) return;

  const before = { post: last.ref, date: last.date };
  const second = await feed.following({ before, limit: PAGE_SIZE, sources });
  assertFeedOrder(second.messages);
  const getKey = ({ chat, id }: MessageRef) => `${getPeerKey(chat)}/${id}`;
  const keys = new Set(first.messages.map(({ ref }) => getKey(ref)));
  assert(!second.messages.some(({ ref }) => keys.has(getKey(ref))), 'Pages of the feed overlap');

  await feed.markRead(before);
  const { readUpTo } = await feed.following({ limit: 1, sources });
  assert(readUpTo && getKey(readUpTo.post) === getKey(last.ref), 'The feed forgot what is read');

  const { recommended, interests } = feed;
  if (interests) {
    const { categories, selectedIds } = await interests.list();
    await interests.select([categories[0].id]);
    assert((await interests.list()).selectedIds.join() === categories[0].id, 'A chosen interest was not kept');
    await interests.select(selectedIds);
  }

  const [post] = recommended ? (await recommended.list({ limit: PAGE_SIZE, shouldRefresh: true })).posts : [];
  if (!post) return;

  const { chat } = post[0].ref;
  await recommended!.setHidden(chat, true);
  const isHidden = (await recommended!.hidden({ limit: PAGE_SIZE })).chats.some(({ ref }) => (
    getPeerKey(ref) === getPeerKey(chat)
  ));
  assert(isHidden, 'A hidden channel is not listed');
  const { posts } = await recommended!.list({ limit: PAGE_SIZE, shouldRefresh: true });
  assert(!posts.some(([{ ref }]) => getPeerKey(ref.chat) === getPeerKey(chat)), 'A hidden channel is recommended');
  await recommended!.setHidden(chat, false);
}

function assertFeedOrder(messages: ProtocolMessage[]) {
  assert(messages.every(({ date }, index) => !index || date <= messages[index - 1].date), 'The feed is out of order');
}

async function checkGroupCall({ adapter, updates }: ConformanceHarness) {
  const { groupCalls, management } = adapter;
  if (!groupCalls || !management) return;

  const { chat } = await management.create({ kind: 'channel', title: 'Conformance call' });
  const { id } = await groupCalls.create(chat.ref);
  assert((await groupCalls.get({ chat: chat.ref }))?.call.id === id, 'A running call is not found by its chat');
  assert(Array.isArray((await groupCalls.participants(id)).items), 'A call has no list of participants');
  await groupCalls.end(id);
  await expectUpdate(updates, (update) => (
    update.type === 'groupCall' && update.call.id === id && Boolean(update.call.isEnded)
  ), 'the end of a call');
  await management.delete(chat.ref);
}

async function checkMiniApps({ adapter }: ConformanceHarness) {
  const { miniApps } = adapter;
  const apps = await miniApps?.attachments?.list();
  if (!apps?.apps.length) return;

  const [{ bot }] = apps.apps;
  const { url } = await miniApps!.open(bot, { source: { type: 'main' } });
  assert(URL.canParse(url), 'A mini app opens with something other than an absolute URL');
}

function getTestChat(adapter: LaleoAdapter, options: ConformanceOptions): Promise<PeerRef> {
  return options.historyChat ? Promise.resolve(options.historyChat) : findChatWithHistory(adapter);
}

async function sendText({ adapter }: ConformanceHarness, options: ConformanceOptions, text: string) {
  return adapter.messages.send({
    chat: await getTestChat(adapter, options), clientId: `conformance-${text}`, draft: { text: { text } },
  });
}

async function findChat(adapter: LaleoAdapter, isMatch: (chat: ProtocolChat) => boolean) {
  const { chats } = await adapter.chats.list({ limit: SCANNED_CHATS });
  return chats?.find(isMatch)?.ref;
}

function canManageTopics({ membership }: ProtocolChat) {
  return membership?.role === 'owner' || Boolean(membership?.rights?.includes('manageTopics'));
}

// Looks at the newest messages of the first chats; a backend without a match skips the check
async function findMessage(adapter: LaleoAdapter, isMatch: (message: ProtocolMessage) => boolean) {
  const { items, next } = await adapter.chats.list({ limit: SCANNED_CHATS });
  const rest = next ? await adapter.chats.list({ limit: SCANNED_CHATS, cursor: next }) : undefined;
  for (const { chat } of [...items, ...rest?.items ?? []]) {
    const page = await adapter.messages.history({ chat, direction: 'older', limit: SCANNED_MESSAGES });
    const message = page.items.find(isMatch);
    if (message) return message;
  }
  return undefined;
}

async function expectUpdate(
  updates: ProtocolUpdate[], isMatch: (update: ProtocolUpdate) => boolean, what: string,
) {
  const deadline = Date.now() + UPDATE_WAIT_MS;
  while (!updates.some(isMatch)) {
    if (Date.now() > deadline) throw new Error(`No update reported ${what}`);
    await pause(POLL_INTERVAL_MS);
  }
}
