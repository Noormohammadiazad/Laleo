// SPDX-License-Identifier: GPL-3.0-only

import type {
  BotsPort, InlineResult, MiniAppsPort, SignInRequest, UserRef, WidgetsPort,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';

import { addMessage, editMessage, requireMessage } from '../chatState';
import { isDefined } from '../collect';
import {
  emit, getWorld, pause, requireChat,
} from '../state';
import { PEERS } from '../world';
import { APP_URL, NAMED_APP, PROFILE_WIDGET } from '../world/showcase';

const ANSWER_DELAY_MS = 200;
const FORTUNE = 'Patience is the best teapot. صبر، بهترین قوری است.';
const TEAS: { title: string; description: string; emoji: string }[] = [
  { title: 'Sencha', description: '70 °C, two minutes', emoji: '🍵' },
  { title: 'چای لاهیجان', description: '۹۵ درجه، ده دقیقه', emoji: '🫖' },
  { title: 'شاي بالنعناع', description: 'مع النعناع الطازج', emoji: '🌿' },
  { title: 'Oolong', description: '85 °C, three minutes', emoji: '🍃' },
];
const COUNT_REGEX = /\d+/;
const SHARED_DATA_REFRESH_SECONDS = 60;
const APP_SESSION_ID = 'app-session-1';

export function createBotsPort(state: MemoryState): BotsPort {
  return {
    start(bot, { chat }) {
      if (chat) {
        addMessage(state, requireChat(state, chat), { sender: bot, text: { text: 'Hello, everyone!' } });
        return Promise.resolve();
      }

      const record = requireChat(state, bot);
      addMessage(state, record, { text: { text: '/start' } });
      addMessage(state, record, { sender: bot, text: { text: 'Welcome back! Pick a button above.' } });
      return Promise.resolve();
    },

    async press(ref, payload) {
      await pause(ANSWER_DELAY_MS);
      if (payload === 'fortune') return { text: FORTUNE, isAlert: true };
      if (payload !== 'count') return undefined;

      const { buttons } = requireMessage(state, ref);
      editMessage(state, ref, {
        buttons: buttons?.map((row) => row.map((button) => (
          button.action.type === 'callback' && button.action.payload === payload
            ? { ...button, text: button.text.replace(COUNT_REGEX, (count) => String(Number(count) + 1)) } : button
        ))),
      });
      return { text: 'Counted!' };
    },

    sharePeers({ chat }, { peers }) {
      const { users } = getWorld(state);
      const names = peers.map(({ id }) => users.get(id)?.firstName).filter(isDefined).join(', ');
      addMessage(state, requireChat(state, chat), { sender: chat, text: { text: `Thanks for sharing ${names}!` } });
      return Promise.resolve();
    },

    inline(_bot, { text }) {
      const items = TEAS
        .map((tea, index): InlineResult => ({
          id: String(index),
          title: `${tea.emoji} ${tea.title}`,
          description: tea.description,
          text: { text: `${tea.emoji} ${tea.title} — ${tea.description}` },
        }))
        .filter(({ title }) => title!.toLocaleLowerCase().includes(text.trim().toLocaleLowerCase()));
      return Promise.resolve({ queryId: 'inline-tea', items });
    },

    async sendInlineResult({
      chat, thread, clientId, resultId, replyTo,
    }) {
      const tea = TEAS[Number(resultId)];
      if (!tea) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown result ${resultId}` });

      await pause(ANSWER_DELAY_MS);
      return addMessage(state, requireChat(state, chat), {
        text: { text: `${tea.emoji} ${tea.title} — ${tea.description}` }, thread, replyTo, viaBot: PEERS.toolboxBot,
      }, clientId);
    },

    signIn: {
      request(request) {
        return Promise.resolve({
          type: 'ask',
          domain: new URL(getSignInUrl(state, request)).hostname,
          bot: PEERS.toolboxBot,
          canMessage: true,
          canSharePhone: true,
        });
      },

      accept(request) {
        const url = new URL(getSignInUrl(state, request));
        url.searchParams.set('token', 'demo');
        return Promise.resolve({ url: url.href });
      },

      decline: () => Promise.resolve(),
    },
  };
}

function getSignInUrl(state: MemoryState, request: SignInRequest) {
  if ('url' in request) return request.url;

  const actions = requireMessage(state, request.message).buttons?.flat().map(({ action }) => action);
  const action = actions?.find((item) => item.type === 'signIn' && item.id === request.buttonId);
  if (action?.type !== 'signIn') throw new ProtocolError({ code: 'NOT_FOUND', message: 'Unknown sign-in button' });
  return action.url;
}

export function createMiniAppsPort(state: MemoryState): MiniAppsPort {
  const allowedBotIds = new Set<string>();
  const attachedBotIds = new Set<string>([PEERS.toolboxBot.id]);

  function requireToolbox({ id }: UserRef) {
    if (id !== PEERS.toolboxBot.id) throw new ProtocolError({ code: 'NOT_FOUND', message: `Bot ${id} has no app` });
  }

  return {
    open(bot, { source, startParam }) {
      requireToolbox(bot);
      const url = new URL(source.type === 'button' ? source.url : APP_URL);
      if (source.type === 'named') url.searchParams.set('app', source.name);
      if (startParam) url.searchParams.set('start', startParam);
      return Promise.resolve({ url: url.href, sessionId: source.type === 'attachment' ? APP_SESSION_ID : undefined });
    },

    // The session ends with the first call: the app posts its message and closes
    keepAlive(bot, sessionId) {
      addMessage(state, requireChat(state, bot), { sender: bot, text: { text: 'Your tea is ready.' } });
      emit(state, { type: 'app.done', sessionId });
      return Promise.resolve();
    },

    sendData(bot, { data }) {
      addMessage(state, requireChat(state, bot), { sender: bot, text: { text: `The app sent: ${data}` } });
      return Promise.resolve();
    },

    invoke: (_bot, method, params) => Promise.resolve(JSON.stringify({ method, params: JSON.parse(params) })),
    named: (_bot, name) => Promise.resolve(name === NAMED_APP.name ? NAMED_APP : undefined),
    canMessage: ({ id }) => Promise.resolve(allowedBotIds.has(id)),

    allowMessages({ id }) {
      allowedBotIds.add(id);
      return Promise.resolve();
    },

    popular: () => Promise.resolve({
      items: [PEERS.toolboxBot], users: [getWorld(state).users.get(PEERS.toolboxBot.id)!], total: 1,
    }),

    attachments: {
      list: () => Promise.resolve({
        apps: attachedBotIds.has(PEERS.toolboxBot.id) ? [{ bot: PEERS.toolboxBot, name: 'Tea timer' }] : [],
        users: [getWorld(state).users.get(PEERS.toolboxBot.id)!],
      }),

      setAttached({ id }, isAttached) {
        if (isAttached) {
          attachedBotIds.add(id);
        } else {
          attachedBotIds.delete(id);
        }
        return Promise.resolve();
      },
    },
  };
}

export function createWidgetsPort(state: MemoryState): WidgetsPort {
  return {
    query: (_source, data) => Promise.resolve(JSON.stringify({ echo: data })),
    sharedData: (source) => Promise.resolve({
      data: 'bot' in source ? PROFILE_WIDGET.sharedData : requireMessage(state, source).widget?.sharedData,
      refreshSeconds: SHARED_DATA_REFRESH_SECONDS,
    }),
  };
}
