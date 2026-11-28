import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import { mapLimit } from './build-index.mjs';

test('mapLimit returns results in input order when later items finish first', async () => {
  const delays = [30, 10, 20];
  const completed = [];
  const results = await mapLimit(delays, 3, async (delay) => {
    await setTimeout(delay);
    completed.push(delay);
    return delay;
  });

  assert.notEqual(completed[0], delays[0]);
  assert.deepEqual(results, delays);
});

test('mapLimit caps concurrent calls at the given limit', async () => {
  let inFlight = 0;
  let maxInFlight = 0;
  await mapLimit([30, 10, 20, 10], 2, async (delay) => {
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await setTimeout(delay);
    inFlight--;
  });

  assert.ok(maxInFlight <= 2, `expected at most 2 active calls, got ${maxInFlight}`);
});
