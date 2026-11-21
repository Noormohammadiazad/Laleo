// SPDX-License-Identifier: GPL-3.0-only

import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';

import { ANIMATIONS } from './animations.ts';
import { FRAME_RATE, toLottie } from './lottie.ts';

type Note = {
  // Seconds
  at: number;
  // Hertz
  pitch: number;
  volume?: number;
  // Seconds until the note has faded to a third
  decay?: number;
  // Holds the note for this long instead of letting it ring out
  hold?: number;
};
type Sound = { duration: number; notes: Note[]; isLoop?: boolean };

const PUBLIC_DIR = path.join('packages', 'engine', 'public');
const SAMPLE_RATE = 44100;
const VOLUME = 0.32;
const ATTACK = 0.004;
const RELEASE = 0.03;
const DEFAULT_DECAY = 0.16;
// Overtones of a wooden bar: ratio, loudness, how much faster they fade
const OVERTONES = [[1, 1, 1], [2, 0.22, 1.6], [3.93, 0.16, 3.2], [9.2, 0.04, 6]];
const VIDEO_SIZE = 256;
const VIDEO_BACKGROUND = 255;
const RGBA_CHANNELS = 4;
const TLOTTIE_PATH = path.join('packages', 'engine', 'src', 'lib', 'tlottie', 'tlottie.wasm');

const [E4, G4, B4, D5, E5] = [329.63, 392, 493.88, 587.33, 659.26];
const [G5, A5, B5, D6, E6] = [783.99, 880, 987.77, 1174.66, 1318.51];

const SOUNDS: Record<string, Sound> = {
  notification: { duration: 1.2, notes: [{ at: 0, pitch: B5 }, { at: 0.11, pitch: E6, decay: 0.3 }] },
  call_connect: {
    duration: 1,
    notes: [{ at: 0, pitch: E5 }, { at: 0.12, pitch: G5 }, { at: 0.24, pitch: B5, decay: 0.28 }],
  },
  call_end: {
    duration: 0.95,
    notes: [{ at: 0, pitch: B4 }, { at: 0.14, pitch: G4 }, { at: 0.28, pitch: E4, decay: 0.24 }],
  },
  call_busy: {
    duration: 3.5,
    notes: [0, 0.5, 1, 1.5, 2, 2.5].flatMap((at) => [
      { at, pitch: 425, hold: 0.25, volume: 0.6 }, { at, pitch: 428, hold: 0.25, volume: 0.3 },
    ]),
  },
  call_ringing: {
    duration: 2.7,
    isLoop: true,
    notes: [{ at: 0.02, pitch: 440, hold: 0.95, volume: 0.45 }, { at: 0.02, pitch: 480, hold: 0.95, volume: 0.45 }],
  },
  call_incoming: {
    duration: 2.4,
    isLoop: true,
    notes: [
      ...[G4, B4, D5, G5, B5, G5, D5, B4].map((pitch, index) => ({ at: index * 0.15, pitch, decay: 0.2 })),
      ...[G5, B5, D6].map((pitch, index) => ({ at: 1.35 + index * 0.15, pitch, decay: 0.24, volume: 0.8 })),
    ],
  },
  voicechat_connecting: {
    duration: 3.2,
    isLoop: true,
    notes: [E5, B5, E5, G5].map((pitch, index) => ({ at: index * 0.8, pitch, volume: 0.5, decay: 0.22 })),
  },
  voicechat_join: { duration: 0.42, notes: [{ at: 0, pitch: E5, decay: 0.08 }, { at: 0.08, pitch: A5, decay: 0.12 }] },
  voicechat_leave: { duration: 0.3, notes: [{ at: 0, pitch: A5, decay: 0.05 }, { at: 0.06, pitch: E5, decay: 0.08 }] },
  voicechat_onallowtalk: {
    duration: 0.9,
    notes: [G5, B5, D6].map((pitch, index) => ({ at: index * 0.09, pitch, decay: 0.2 })),
  },
  voicechat_recordstart: {
    duration: 0.7,
    notes: [{ at: 0, pitch: D6, decay: 0.07 }, { at: 0.16, pitch: D6, decay: 0.12 }],
  },
};

// Plays and draws the default sounds and the video for browsers without scripts. Needs `ffmpeg` on the path.
async function main() {
  await Promise.all([
    ...Object.entries(SOUNDS).map(([name, sound]) => encode(renderSound(sound), [
      '-f', 's16le', '-ar', String(SAMPLE_RATE), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '96k',
    ], `${name}.mp3`)),
    encode(await renderVideo(), [
      '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${VIDEO_SIZE}x${VIDEO_SIZE}`, '-r', String(FRAME_RATE), '-i', '-',
      '-codec:v', 'libx264', '-crf', '24', '-preset', 'veryslow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    ], 'nojs.mp4'),
  ]);
  process.stdout.write(`${Object.keys(SOUNDS).length} sounds and a video\n`);
}

function renderSound({ duration, notes, isLoop }: Sound) {
  const samples = new Float32Array(Math.round(duration * SAMPLE_RATE));
  notes.forEach(({ at, pitch, volume = 1, decay = DEFAULT_DECAY, hold }) => {
    const start = Math.round(at * SAMPLE_RATE);
    const length = hold ? Math.round((hold + RELEASE) * SAMPLE_RATE) : Math.round(decay * 7 * SAMPLE_RATE);
    for (let index = 0; index < length; index++) {
      // What still rings at the end of a loop goes on at its start
      const target = isLoop ? (start + index) % samples.length : start + index;
      if (target >= samples.length) break;
      const time = index / SAMPLE_RATE;
      const attack = Math.min(1, time / ATTACK);
      samples[target] += volume * attack * (hold
        ? Math.sin(2 * Math.PI * pitch * time) * Math.min(1, (hold + RELEASE - time) / RELEASE)
        : OVERTONES.reduce((sum, [ratio, loudness, speed]) => (
          sum + loudness * Math.sin(2 * Math.PI * pitch * ratio * time) * Math.exp(-time * speed / decay)
        ), 0));
    }
  });

  const buffer = Buffer.alloc(samples.length * 2);
  const fadeStart = samples.length - RELEASE * SAMPLE_RATE;
  samples.forEach((sample, index) => {
    const fade = isLoop ? 1 : Math.min(1, (samples.length - index) / (samples.length - fadeStart));
    buffer.writeInt16LE(Math.round(Math.tanh(sample * VOLUME * fade) * 32767), index * 2);
  });
  return buffer;
}

async function renderVideo() {
  const animation = ANIMATIONS.DuckNothingFound;
  const json = Buffer.from(JSON.stringify(toLottie(animation)));
  const { instance } = await WebAssembly.instantiate(await fs.readFile(TLOTTIE_PATH), {});
  const tlottie = instance.exports as any;
  const pointer = tlottie.tlottie_alloc(json.length);
  new Uint8Array(tlottie.memory.buffer).set(json, pointer);
  const player = tlottie.tlottie_new_with_options(pointer, json.length, 0, 0, 0);

  return Buffer.concat(Array.from({ length: animation.duration }, (_, frame) => {
    // A call can grow the memory, which detaches earlier views of it
    const pixelsPointer = tlottie.tlottie_render(player, frame, VIDEO_SIZE, VIDEO_SIZE, 1);
    const pixels = new Uint8Array(tlottie.memory.buffer, pixelsPointer, VIDEO_SIZE * VIDEO_SIZE * RGBA_CHANNELS);
    const colors = Buffer.alloc(VIDEO_SIZE * VIDEO_SIZE * 3);
    for (let index = 0; index < VIDEO_SIZE * VIDEO_SIZE; index++) {
      const opacity = pixels[index * RGBA_CHANNELS + 3] / VIDEO_BACKGROUND;
      for (let channel = 0; channel < 3; channel++) {
        colors[index * 3 + channel] = Math.round(
          pixels[index * RGBA_CHANNELS + channel] * opacity + VIDEO_BACKGROUND * (1 - opacity),
        );
      }
    }
    return colors;
  }));
}

function encode(input: Buffer, options: string[], file: string) {
  return new Promise<void>((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', [
      '-v', 'error', '-y', ...options, '-map_metadata', '-1', '-fflags', '+bitexact', path.join(PUBLIC_DIR, file),
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    ffmpeg.on('error', reject);
    ffmpeg.on('close', (code) => (code ? reject(new Error(`ffmpeg failed on ${file}`)) : resolve()));
    ffmpeg.stdin.end(input);
  });
}

await main();
