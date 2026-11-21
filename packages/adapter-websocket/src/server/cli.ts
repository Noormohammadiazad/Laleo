#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-only

/* eslint-disable no-console */

import { parseArgs } from 'node:util';

import { startLaleoServer } from './index';

const DEFAULT_PORT = '8090';
const LOBBY = { id: 'lobby', title: 'Lobby', about: 'Everyone who signs in on this server' };
const HELP = `Usage: laleo-server [--port 8090] [--host 127.0.0.1]

A small messaging server for the WebSocket adapter of Laleo. It keeps everything in memory and prints sign-in codes
here instead of sending them, so run it for development and demos only.`;

async function main() {
  const { values: { port, host, help } } = parseArgs({
    options: {
      port: { type: 'string', default: DEFAULT_PORT },
      host: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (help) {
    console.log(HELP);
    return;
  }

  const { url } = await startLaleoServer({
    port: Number(port),
    host,
    groups: [LOBBY],
    deliverCode: (phone, code) => console.log(`Sign-in code for +${phone}: ${code}`),
  });
  console.log(`The server is at ${url}`);
}

void main();
