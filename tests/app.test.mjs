import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateWorkedMinutes,
  formatMinutes,
  subtractOverlap,
  timeToMinutes,
} from '../app.js';

test('timeToMinutes parses HH:MM values', () => {
  assert.equal(timeToMinutes('08:03'), 483);
  assert.equal(timeToMinutes('23:59'), 1439);
  assert.equal(timeToMinutes('24:00'), null);
  assert.equal(timeToMinutes('abc'), null);
});

test('formatMinutes formats hours and padded minutes', () => {
  assert.equal(formatMinutes(0), '0:00');
  assert.equal(formatMinutes(45), '0:45');
  assert.equal(formatMinutes(480), '8:00');
  assert.equal(formatMinutes(2385), '39:45');
});

test('subtractOverlap subtracts only break overlap', () => {
  assert.equal(subtractOverlap(8 * 60, 12 * 60, 12 * 60, 13 * 60 + 30), 240);
  assert.equal(subtractOverlap(8 * 60, 12 * 60 + 30, 12 * 60, 13 * 60 + 30), 240);
  assert.equal(subtractOverlap(8 * 60, 14 * 60, 12 * 60, 13 * 60 + 30), 270);
  assert.equal(subtractOverlap(18 * 60, 19 * 60, 17 * 60 + 30, 18 * 60 + 30), 30);
});

test('early arrival starts at 08:00 and deducts lunch', () => {
  assert.deepEqual(calculateWorkedMinutes('07:45', '17:30'), {
    status: 'complete',
    minutes: 480,
  });
});

test('full dinner/rest interval is deducted', () => {
  assert.deepEqual(calculateWorkedMinutes('08:00', '18:30'), {
    status: 'complete',
    minutes: 480,
  });
});

test('partial dinner/rest interval is deducted', () => {
  assert.deepEqual(calculateWorkedMinutes('08:00', '18:00'), {
    status: 'complete',
    minutes: 480,
  });
});

test('times before lunch do not deduct lunch', () => {
  assert.deepEqual(calculateWorkedMinutes('08:00', '11:30'), {
    status: 'complete',
    minutes: 210,
  });
});

test('missing arrival or departure is incomplete', () => {
  assert.deepEqual(calculateWorkedMinutes('', '18:00'), {
    status: 'incomplete',
    minutes: 0,
  });
  assert.deepEqual(calculateWorkedMinutes('08:00', ''), {
    status: 'incomplete',
    minutes: 0,
  });
});

test('departure earlier than arrival is invalid', () => {
  assert.deepEqual(calculateWorkedMinutes('18:00', '08:00'), {
    status: 'invalid',
    minutes: 0,
  });
});
