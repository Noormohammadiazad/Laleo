// SPDX-License-Identifier: GPL-3.0-only

import type { Page, ProtocolMessage, ProtocolUser } from './entities';
import type { PhotoMedia, ProtocolMedia } from './media';
import type {
  MediaRef, MessageRef, PeerRef, UserRef,
} from './refs';
import type { FormattedText } from './text';

export type ButtonStyle = 'primary' | 'success' | 'destructive';

// What a button under a message does
export type InlineAction =
  | { type: 'url'; url: string }
  // Reported to the bot with `BotsPort.press`
  | { type: 'callback'; payload: string }
  // Opens a page of the bot with `MiniAppsPort.open`
  | { type: 'app'; url: string }
  // Starts an inline query, in this chat or one the user picks
  | { type: 'inlineQuery'; text: string; isSameChat?: true }
  | { type: 'profile'; user: UserRef }
  | { type: 'copy'; text: string }
  // Pays for the message through `PaymentsPort.checkout`
  | { type: 'pay' }
  // Opens a site and offers to sign in there with this account; see `SignInPort`. `id` is unique in the message.
  | { type: 'signIn'; url: string; id: number };

export type InlineButton = { text: string; style?: ButtonStyle; action: InlineAction };

// What a button that stands in for the keyboard does. `text` sends its own text.
export type KeyboardAction =
  | { type: 'text' }
  | { type: 'sharePhone' }
  | { type: 'createPoll'; isQuiz?: true }
  // Shares peers the user picks, with `BotsPort.sharePeers`. `id` is unique in the message.
  | { type: 'sharePeers'; id: number; kind: 'user' | 'group' | 'channel'; maxCount: number }
  | { type: 'app'; url: string };

export type KeyboardButton = { text: string; style?: ButtonStyle; action: KeyboardAction };

export type BotKeyboard = {
  rows: KeyboardButton[][];
  placeholder?: string;
  // Folds after one use
  isOneTime?: true;
} | {
  // Takes away the keyboard of an earlier message
  isRemoved: true;
};

export type BotCommand = { command: string; description: string };

export type BotInfo = {
  // Shown before the chat has messages
  description?: string;
  commands?: BotCommand[];
  // Opens from the composer instead of the list of commands
  menuApp?: { title: string; url: string };
  privacyPolicyUrl?: string;
};

export type InlineResult = {
  id: string;
  title?: string;
  description?: string;
  url?: string;
  // Drawn as a tile when the results are a gallery
  media?: ProtocolMedia;
  thumbnail?: PhotoMedia;
  // The message the result sends, for the local copy
  text?: FormattedText;
};

export type InlineResults = {
  // Names these results in `sendInlineResult`
  queryId: string;
  items: InlineResult[];
  isGallery?: true;
  next?: string;
  // Offers to open the bot, such as to connect an account first
  action?: { text: string; startParam: string } | { text: string; appUrl: string };
};

export type ButtonAnswer = { text?: string; isAlert?: true; url?: string };

export interface BotsPort {
  // Presses "Start": in the bot's own chat, or in a group it was added to
  start(bot: UserRef, query: { chat?: PeerRef; param?: string }): Promise<void>;
  // Presses a `callback` button and waits for the bot's answer
  press(message: MessageRef, payload: string): Promise<ButtonAnswer | undefined>;
  sharePeers?(message: MessageRef, query: { buttonId: number; peers: PeerRef[] }): Promise<void>;

  // With `bots.inline`: what the user types after a bot's handle
  inline?(bot: UserRef, query: { chat: PeerRef; text: string; cursor?: string }): Promise<InlineResults & {
    users?: ProtocolUser[];
  }>;
  sendInlineResult?(query: {
    chat: PeerRef; thread?: string; clientId: string; queryId: string; resultId: string; replyTo?: string;
  }): Promise<ProtocolMessage>;

  // With `bots.signIn`
  signIn?: SignInPort;
}

export type SignInRequest = { url: string } | { message: MessageRef; buttonId: number };

// Signing in to sites with this account, from a link or a button
export interface SignInPort {
  // `open` needs no consent; `ask` shows the user what the site gets
  request(request: SignInRequest): Promise<
    | { type: 'open'; url: string }
    | { type: 'ask'; domain: string; bot?: UserRef; canMessage?: true; canSharePhone?: true }
  >;
  accept(request: SignInRequest, grant: { canMessage?: boolean; canSharePhone?: boolean }): Promise<{ url: string }>;
  decline?(request: SignInRequest): Promise<void>;
}

// The app's colors as `#rrggbb`, for a mini app to match
export type AppTheme = {
  background: string;
  secondaryBackground: string;
  sectionBackground: string;
  headerBackground: string;
  separator: string;
  text: string;
  hint: string;
  subtitle: string;
  sectionHeader: string;
  link: string;
  accent: string;
  button: string;
  buttonText: string;
  destructive: string;
};

export type AppSource =
  // The app of the bot's profile
  | { type: 'main' }
  // The bot's menu button
  | { type: 'menu' }
  // A button with an `app` action
  | { type: 'button'; url: string; isKeyboard?: true }
  // An app with a link of its own, `<bot>/<name>`
  | { type: 'named'; name: string }
  // The attachment menu
  | { type: 'attachment' };

export type AppLaunch = {
  // The page to load, with whatever the bot needs to know the user
  url: string;
  // Set for an app that may post a message to the chat when it closes; `keepAlive` keeps it open
  sessionId?: string;
  isFullscreen?: true;
};

export type NamedApp = {
  name: string;
  title: string;
  description?: string;
  cover?: PhotoMedia;
  // Ask before opening whether the bot may write to the user
  isMessageAccessRequested?: true;
};

export type AttachedApp = {
  bot: UserRef;
  name: string;
  // A monochrome SVG
  icon?: MediaRef;
  isInactive?: true;
  // Chats whose attachment menu offers the app, every chat by default. `ownChat` is the chat with the bot itself.
  chatKinds?: ('ownChat' | 'users' | 'bots' | 'groups' | 'channels')[];
};

// Pages of bots that open over a chat. They talk to the app through the bridge of `docs/MINI_APPS.md`.
export interface MiniAppsPort {
  open(bot: UserRef, query: {
    source: AppSource;
    chat?: PeerRef;
    startParam?: string;
    theme?: AppTheme;
    canMessage?: boolean;
  }): Promise<AppLaunch>;
  // Called every minute while an app with a `sessionId` is open; rejects once the session is over
  keepAlive?(bot: UserRef, sessionId: string): Promise<void>;
  // What an app opened from a keyboard button hands to its bot
  sendData?(bot: UserRef, query: { buttonText: string; data: string }): Promise<void>;
  // A request of the app to its own backend part, as `invoke` of the bridge
  invoke?(bot: UserRef, method: string, params: string): Promise<string>;
  named?(bot: UserRef, name: string): Promise<NamedApp | undefined>;
  // Whether the bot may write to the user, and granting it
  canMessage?(bot: UserRef): Promise<boolean>;
  allowMessages?(bot: UserRef): Promise<void>;
  popular?(query: { cursor?: string; limit: number }): Promise<Page<UserRef>>;

  // With `miniApps.attachments`: apps the user keeps in the attachment menu
  attachments?: {
    list(): Promise<{ apps: AttachedApp[]; users?: ProtocolUser[] }>;
    setAttached(bot: UserRef, isAttached: boolean): Promise<void>;
  };
}

// A small interactive page inside a message. It runs in a sandbox without network access of its own.
export type Widget = {
  id: string;
  html: string;
  width: number;
  height: number;
  // The page may ask its bot with `WidgetsPort.query`, and do so without a click with `canQueryInBackground`
  canQuery?: true;
  canQueryInBackground?: true;
  // State of this copy, which the bot changes with `message.edit`
  chatData?: string;
  // State all copies share; `WidgetsPort.sharedData` refreshes it
  sharedData?: string;
};

// The page a bot shows in place of its profile, as wide as the profile and as tall as the page asks
export type ProfileWidget = Omit<Widget, 'id' | 'width' | 'height'>;

// The page of a message, or the one of a bot's profile
export type WidgetSource = MessageRef | { bot: UserRef };

export interface WidgetsPort {
  // Hands `data` to the bot and returns its answer. Rejects with `RATE_LIMITED` when the page asks too often.
  query(source: WidgetSource, data: string): Promise<string | undefined>;
  sharedData?(source: WidgetSource): Promise<{ data?: string; refreshSeconds: number }>;
}
