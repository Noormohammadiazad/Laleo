// SPDX-License-Identifier: GPL-3.0-only

import type { BusinessProfile } from '@laleo/protocol';

import type { ApiTimezone, ApiUserFullInfo } from '../../api/types';
import type { NormalizeContext } from './context';

import { buildApiMediaContent } from './media';

const OFFSET_REGEX = /([+-]\d{2}):?(\d{2})?/;
const SECONDS_IN_MINUTE = 60;
const MINUTES_IN_HOUR = 60;

export function buildApiBusiness(
  context: NormalizeContext, {
    address, coordinates, hours, intro,
  }: BusinessProfile, date: number,
): Pick<ApiUserFullInfo, 'businessLocation' | 'businessWorkHours' | 'businessIntro'> {
  return {
    businessLocation: address !== undefined ? {
      address, geo: coordinates && { lat: coordinates.latitude, long: coordinates.longitude },
    } : undefined,
    businessWorkHours: hours && {
      timezoneId: hours.timeZone,
      workHours: hours.ranges.map(({ start, end }) => ({ startMinute: start, endMinute: end })),
    },
    businessIntro: intro && {
      title: intro.title,
      description: intro.text,
      sticker: intro.sticker && buildApiMediaContent(context, intro.sticker, date).sticker,
    },
  };
}

// The time zones the browser knows, with their offsets now
export function buildApiTimezones(now: Date): ApiTimezone[] {
  return Intl.supportedValuesOf('timeZone').map((id) => ({
    id, name: id.replaceAll('_', ' '), utcOffset: getUtcOffset(id, now),
  }));
}

function getUtcOffset(timeZone: string, now: Date) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(now).find(({ type }) => type === 'timeZoneName')!.value;
  const [, hours, minutes = '0'] = name.match(OFFSET_REGEX) ?? [];
  if (hours === undefined) return 0;

  const sign = hours.startsWith('-') ? -1 : 1;
  return (Number(hours) * MINUTES_IN_HOUR + sign * Number(minutes)) * SECONDS_IN_MINUTE;
}
