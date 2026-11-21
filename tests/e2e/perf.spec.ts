// SPDX-License-Identifier: GPL-3.0-only

import type { Browser, CDPSession, Page, TestInfo } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

import type { AppDriver } from './support/app';

import { expect, prepareContext, test } from './support/app';

type ScrollCounts = {
  scrollCalls: number;
  scrollLayouts: number;
  scrollLayers: number;
};

type ScrollTimes = {
  scrollWorkMs: number;
  frameCount: number;
  frameP50Ms: number;
  frameP95Ms: number;
  frameMaxMs: number;
  longTaskCount: number;
  longestTaskMs: number;
};

type PerfMetrics = ScrollCounts & ScrollTimes & {
  system: string;
  calibrationMs: number;
  firstChatListMs: number;
};

type ScrollBudgets = Pick<ScrollTimes, 'scrollWorkMs' | 'frameP95Ms' | 'longestTaskMs'>;

type PerfState = {
  frames: number[];
  longTasks: number[];
  isRunning: boolean;
};

const BASELINES_PATH = path.join('baselines', 'perf.json');
// The times of the clock are compared with this one everywhere, and a system without numbers of its own uses it for all
const REFERENCE_SYSTEM = 'darwin-arm64';
const RESULT_PATH = path.join('test-results', 'perf', 'scroll.json');
const IS_BASELINE_UPDATE = process.env.LALEO_PERF_UPDATE === '1';
const SCROLL_STEPS = 160;
const SCROLL_DELTA = -600;
const SCROLL_STEP_PAUSE_MS = 16;
const SCROLL_SETTLE_MS = 1000;
// How much is done while scrolling depends on the system, but hardly on the speed of the machine
const SCROLL_CALLS_RATIO = 1.2;
// Slow machines spread the same work over more layouts; one forced in every step still more than doubles them
const SCROLL_LAYOUTS_RATIO = 2;
const SCROLL_LAYERS_RATIO = 1.25;
// Whatever else the machine does only adds to the times: a scroll over its budgets is timed again, and a regression stays
const SCROLL_SAMPLES = 3;
// A machine is as much slower than the one of the baseline as it needs longer for a fixed piece of work, and the
// budgets grow with that. A faster one keeps the budgets of the baseline.
const CALIBRATION_SAMPLES = 7;
const CALIBRATION_ROWS = 6000;
const SCROLL_WORK_RATIO = 1.25;
const FRAME_P95_RATIO = 1.05;
// Headless frame timing jitters by about a frame; the slack absorbs that without hiding a real regression
const FRAME_P95_SLACK_MS = 2;
// Below this the browser does not report a task as long
const LONG_TASK_MS = 50;
const LONGEST_TASK_RATIO = 1.5;
// The fastest of a few cold starts, because whatever else the machine does only adds to a start
const STARTUP_SAMPLES = 3;
const STARTUP_TIMEOUT_MS = 15_000;
// A start keeps several threads busy, and the calibration only one: on two cores it takes half as long again
const FIRST_CHAT_LIST_RATIO = 2;
// The list is virtualized, so progress back through history shows in the oldest rendered message, not the count
const MIN_HISTORY_DEPTH = 1000;
// The cold starts and four scrolls take 45 s on a fast machine, and more than twice that on slow cores
const PERF_TIMEOUT_MS = 180_000;

test('scrolling back through the 5,000-message history', async ({ app, page, browser }, testInfo) => {
  test.setTimeout(PERF_TIMEOUT_MS);

  const calibrationMs = await measureCalibration(browser);
  const firstChatListMs = await measureFirstChatList(browser, testInfo);

  const system = `${process.platform}-${process.arch}`;
  const baselines = JSON.parse(fs.readFileSync(BASELINES_PATH, 'utf8')) as PerfMetrics[];
  const reference = baselines.find((baseline) => baseline.system === REFERENCE_SYSTEM)!;
  const systemBaseline = baselines.find((baseline) => baseline.system === system) || reference;
  const slowness = getSlowness(calibrationMs, reference);
  const budgets: ScrollBudgets = {
    scrollWorkMs: systemBaseline.scrollWorkMs * SCROLL_WORK_RATIO * getSlowness(calibrationMs, systemBaseline),
    frameP95Ms: (reference.frameP95Ms * FRAME_P95_RATIO + FRAME_P95_SLACK_MS) * slowness,
    longestTaskMs: Math.max(LONG_TASK_MS, reference.longestTaskMs) * LONGEST_TASK_RATIO * slowness,
  };

  await page.addInitScript(() => {
    const state: PerfState = { frames: [], longTasks: [], isRunning: false };
    (window as unknown as { laleoPerf: PerfState }).laleoPerf = state;
  });
  const session = await page.context().newCDPSession(page);
  // Processor time, without what the thread spends waiting for a core or for other threads
  await session.send('Performance.enable', { timeDomain: 'threadTicks' });

  let times = await timeScroll(app, session);
  let sampleCount = 1;
  while (!IS_BASELINE_UPDATE && sampleCount < SCROLL_SAMPLES && !getIsWithinBudgets(times, budgets)) {
    times = await timeScroll(app, session);
    sampleCount++;
  }

  const metrics: PerfMetrics = {
    system, calibrationMs, firstChatListMs, ...await countScrollWork(app, session), ...times,
  };
  const report = JSON.stringify(metrics, undefined, 2);
  fs.mkdirSync(path.dirname(RESULT_PATH), { recursive: true });
  fs.writeFileSync(RESULT_PATH, `${report}\n`);
  await testInfo.attach('perf-metrics', { body: report, contentType: 'application/json' });
  testInfo.annotations.push({
    type: 'perf', description: `${slowness.toFixed(2)} times the baseline machine's time, ${sampleCount} timed scrolls`,
  });

  if (IS_BASELINE_UPDATE) {
    const otherBaselines = baselines.filter((baseline) => baseline.system !== system);
    fs.writeFileSync(BASELINES_PATH, `${JSON.stringify([metrics, ...otherBaselines], undefined, 2)}\n`);
    return;
  }

  expect.soft(metrics.scrollCalls, 'function calls while scrolling').toBeLessThanOrEqual(
    systemBaseline.scrollCalls * SCROLL_CALLS_RATIO,
  );
  expect.soft(metrics.scrollLayouts, 'layouts while scrolling').toBeLessThanOrEqual(
    systemBaseline.scrollLayouts * SCROLL_LAYOUTS_RATIO,
  );
  expect.soft(metrics.scrollLayers, 'most layers while scrolling').toBeLessThanOrEqual(
    systemBaseline.scrollLayers * SCROLL_LAYERS_RATIO,
  );
  expect.soft(metrics.scrollWorkMs, 'main thread work while scrolling').toBeLessThanOrEqual(budgets.scrollWorkMs);
  expect.soft(metrics.frameP95Ms, 'p95 frame time').toBeLessThanOrEqual(budgets.frameP95Ms);
  expect.soft(metrics.longestTaskMs, 'longest task while scrolling').toBeLessThanOrEqual(budgets.longestTaskMs);
  expect.soft(metrics.firstChatListMs, 'time to the first chat list').toBeLessThanOrEqual(
    reference.firstChatListMs * FIRST_CHAT_LIST_RATIO * slowness,
  );
});

async function timeScroll(app: AppDriver, session: CDPSession): Promise<ScrollTimes> {
  const { page } = app;
  await openHistory(app);
  await page.evaluate(() => {
    const state = (window as unknown as { laleoPerf: PerfState }).laleoPerf;
    new PerformanceObserver((list) => {
      list.getEntries().forEach((entry) => state.longTasks.push(entry.duration));
    }).observe({ type: 'longtask' });

    let lastFrameAt = performance.now();
    state.isRunning = true;
    const recordFrame = (now: number) => {
      state.frames.push(now - lastFrameAt);
      lastFrameAt = now;
      if (state.isRunning) requestAnimationFrame(recordFrame);
    };
    requestAnimationFrame(recordFrame);
  });

  const workBefore = await readMetric(session, 'TaskDuration');
  await scrollBack(page);
  const scrollWorkMs = Math.round((await readMetric(session, 'TaskDuration') - workBefore) * 1000);

  const frameMetrics = await page.evaluate(() => {
    const state = (window as unknown as { laleoPerf: PerfState }).laleoPerf;
    state.isRunning = false;
    const frames = state.frames.slice(1).sort((left, right) => left - right);
    const percentile = (share: number) => frames[Math.min(frames.length - 1, Math.floor(frames.length * share))];
    const round = (value: number) => Math.round(value * 10) / 10;

    return {
      frameCount: frames.length,
      frameP50Ms: round(percentile(0.5)),
      frameP95Ms: round(percentile(0.95)),
      frameMaxMs: round(frames[frames.length - 1]),
      longTaskCount: state.longTasks.length,
      longestTaskMs: Math.max(0, ...state.longTasks),
    };
  });
  return { scrollWorkMs, ...frameMetrics };
}

// Counting calls slows scripts down, so this scroll is not timed
async function countScrollWork(app: AppDriver, session: CDPSession): Promise<ScrollCounts> {
  await openHistory(app);

  let scrollLayers = 0;
  session.on('LayerTree.layerTreeDidChange', ({ layers = [] }) => {
    scrollLayers = Math.max(scrollLayers, layers.length);
  });
  await session.send('LayerTree.enable');
  await session.send('Profiler.enable');
  await session.send('Profiler.startPreciseCoverage', { callCount: true });
  const layoutsBefore = await readMetric(session, 'LayoutCount');

  await scrollBack(app.page);

  const scrollLayouts = await readMetric(session, 'LayoutCount') - layoutsBefore;
  const { result } = await session.send('Profiler.takePreciseCoverage');
  // The first range of a function is the function itself
  const scrollCalls = result.flatMap(({ functions }) => functions)
    .reduce((sum, { ranges }) => sum + ranges[0].count, 0);
  return { scrollCalls, scrollLayouts, scrollLayers };
}

async function openHistory(app: AppDriver) {
  await app.openMain();
  await app.openChat('Alex Morgan');
}

async function scrollBack(page: Page) {
  const oldestMessageIdBefore = await readOldestMessageId(page);
  await page.locator('#MiddleColumn .MessageList').hover();
  for (let step = 0; step < SCROLL_STEPS; step++) {
    await page.mouse.wheel(0, SCROLL_DELTA);
    await page.waitForTimeout(SCROLL_STEP_PAUSE_MS);
  }
  await page.waitForTimeout(SCROLL_SETTLE_MS);
  expect(oldestMessageIdBefore - await readOldestMessageId(page), 'messages scrolled back through')
    .toBeGreaterThan(MIN_HISTORY_DEPTH);
}

function getSlowness(calibrationMs: number, baseline: PerfMetrics) {
  return Math.max(1, calibrationMs / baseline.calibrationMs);
}

function getIsWithinBudgets(times: ScrollTimes, budgets: ScrollBudgets) {
  return times.scrollWorkMs <= budgets.scrollWorkMs
    && times.frameP95Ms <= budgets.frameP95Ms
    && times.longestTaskMs <= budgets.longestTaskMs;
}

// The time of a fixed piece of scripting, style and layout work on an empty page
async function measureCalibration(browser: Browser) {
  const page = await browser.newPage();
  const samples: number[] = [];
  for (let index = 0; index < CALIBRATION_SAMPLES; index++) {
    samples.push(await page.evaluate(runCalibrationWork, CALIBRATION_ROWS));
  }
  await page.close();
  samples.sort((left, right) => left - right);
  return Math.round(samples[Math.floor(samples.length / 2)] * 10) / 10;
}

function runCalibrationWork(rowCount: number) {
  const startedAt = performance.now();
  const root = document.createElement('div');
  root.style.cssText = 'display: flex; flex-wrap: wrap; width: 640px';
  const words = new Map<string, number>();
  for (let index = 0; index < rowCount; index++) {
    const row = document.createElement('p');
    row.className = `row-${index % 10}`;
    row.textContent = `${(index * 7919) % 104729} ${index.toString(36)} calibration`;
    row.textContent.split(' ').forEach((word) => words.set(word, (words.get(word) || 0) + 1));
    root.append(row);
  }
  document.body.append(root);
  root.getBoundingClientRect();
  root.style.width = '480px';
  root.getBoundingClientRect();
  root.remove();
  return performance.now() - startedAt;
}

async function readMetric(session: CDPSession, metricName: string) {
  const { metrics } = await session.send('Performance.getMetrics');
  return metrics.find(({ name }) => name === metricName)!.value;
}

// Cold starts in fresh contexts: no cache, no service worker, only the stored session
async function measureFirstChatList(browser: Browser, testInfo: TestInfo) {
  const {
    baseURL, viewport, colorScheme, locale, timezoneId,
  } = testInfo.project.use;
  const samples: number[] = [];

  for (let index = 0; index < STARTUP_SAMPLES; index++) {
    const context = await browser.newContext({
      baseURL, viewport, colorScheme, locale, timezoneId, serviceWorkers: 'allow',
    });
    await prepareContext(context);
    const page = await context.newPage();
    await page.addInitScript(() => {
      new MutationObserver((_mutations, observer) => {
        if (document.querySelector('#LeftColumn .ListItem.Chat')) {
          (window as unknown as { laleoChatListReadyAt: number }).laleoChatListReadyAt = performance.now();
          observer.disconnect();
        }
      }).observe(document, { childList: true, subtree: true });
    });

    await page.goto('/');
    await expect(page.locator('#LeftColumn .ListItem.Chat').first()).toBeVisible({ timeout: STARTUP_TIMEOUT_MS });
    samples.push(await page.evaluate(readChatListReadyAt));
    await context.close();
  }

  await testInfo.attach('first-chat-list-samples', { body: samples.join('\n'), contentType: 'text/plain' });
  return Math.round(Math.min(...samples) * 10) / 10;
}

function readChatListReadyAt() {
  return (window as unknown as { laleoChatListReadyAt: number }).laleoChatListReadyAt;
}

function readOldestMessageId(page: Page) {
  return page.evaluate(() => Math.min(...[...document.querySelectorAll('#MiddleColumn .Message[data-message-id]')]
    .map((element) => Number(element.getAttribute('data-message-id')))));
}
