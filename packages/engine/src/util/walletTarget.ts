// SPDX-License-Identifier: GPL-3.0-only

// Addresses, invoices and tokens are shown in groups of four characters, so a reader can compare them piece by piece

const TARGET_GROUP_REGEX = /.{1,4}/g;
export const TARGET_GROUPS_PER_LINE = 4;
const TARGET_EDGE_LENGTH = 6;

export function splitTargetIntoGroups(target: string): string[] {
  return target.match(TARGET_GROUP_REGEX) || [];
}

export function getTargetGroupSeparator(index: number, total: number, groupsPerLine = TARGET_GROUPS_PER_LINE): string {
  if (index === total - 1) return '';

  if (index % groupsPerLine === groupsPerLine - 1) return '\n';

  return ' ';
}

// Neighbouring groups differ in a line and between lines, like a chessboard
export function getIsAlternateTargetGroup(index: number, groupsPerLine = TARGET_GROUPS_PER_LINE) {
  return (index + Math.floor(index / groupsPerLine)) % 2 === 1;
}

export function formatTargetInGroups(target: string) {
  const groups = splitTargetIntoGroups(target);

  return groups.map((group, index) => group + getTargetGroupSeparator(index, groups.length)).join('');
}

export function splitTargetInHalves(target: string): [string, string] {
  const groups = splitTargetIntoGroups(target);
  const half = Math.ceil(groups.length / 2);

  return [groups.slice(0, half).join(' '), groups.slice(half).join(' ')];
}

export function shortenTarget(target: string, edgeLength = TARGET_EDGE_LENGTH): string {
  return target.length > edgeLength * 2 + 1 ? `${target.slice(0, edgeLength)}…${target.slice(-edgeLength)}` : target;
}
