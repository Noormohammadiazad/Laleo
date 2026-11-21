// SPDX-License-Identifier: GPL-3.0-only

// Former to current ids of one chat's messages, sent when the runtime had to spread their order out again
export type MessageIdMap = Record<number, number>;

// A local message has a fraction after the id of the message it follows, and keeps it
export function remapMessageId(idMap: MessageIdMap, id: number) {
  const base = Math.floor(id);
  const newBase = idMap[base];

  return newBase !== undefined ? newBase + (id - base) : id;
}
